import { beforeEach, describe, expect, it } from 'vitest';
import { WEEK_DAYS } from '@/utils/availability';
import { DEMO_ADMIN_EMAIL, DEMO_PASSWORD, getDb, resetDb, saveDb } from './db';
import * as admin from './admin.service';
import * as announcements from './announcements.service';
import * as auth from './auth.service';
import * as sessions from './sessions.service';
import * as tutors from './tutors.service';

function signInAs(userId: string | null) {
  const db = getDb();
  db.currentUserId = userId;
  saveDb();
}

function tomorrowAt(hour: number): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(hour, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hour)}:00:00`;
}

function walletOf(userId: string) {
  return getDb().wallets[userId];
}

beforeEach(() => {
  resetDb();
  signInAs('admin-001');
});

describe('demo admin seed', () => {
  it('seeds moderation state for the admin console', async () => {
    const users = await admin.listUsers();
    expect(users.some((u) => u.suspended && u.suspendedReason)).toBe(true);
    const tutorRows = users.filter((u) => u.role === 'TUTOR');
    expect(tutorRows.every((u) => u.tutor !== null)).toBe(true);
    const reviews = await admin.listReviews();
    expect(reviews.some((r) => r.hidden)).toBe(true);
    const log = await admin.listAuditLog();
    expect(log.length).toBeGreaterThanOrEqual(8);
    const db = getDb();
    expect(db.tutors.filter((t) => !t.verified).length).toBeGreaterThan(0);
    expect(db.tutors.filter((t) => t.featured).length).toBe(1);
  });
});

describe('demo admin: suspend and reactivate', () => {
  it('blocks sign-in while suspended and restores it on reactivation', async () => {
    const suspended = await admin.suspendUser('student-mary', 'Chargeback fraud');
    expect(suspended.suspended).toBe(true);
    expect(suspended.suspendedReason).toBe('Chargeback fraud');

    await expect(
      auth.login({ email: 'mary.demo@tutorug.ug', password: DEMO_PASSWORD }),
    ).rejects.toMatchObject({ status: 403, message: 'This account has been suspended. Contact support.' });

    await auth.login({ email: DEMO_ADMIN_EMAIL, password: DEMO_PASSWORD });
    const restored = await admin.reactivateUser('student-mary');
    expect(restored.suspended).toBe(false);
    expect(restored.suspendedReason).toBeNull();

    const login = await auth.login({ email: 'mary.demo@tutorug.ug', password: DEMO_PASSWORD });
    expect(login.userId).toBe('student-mary');
  });

  it('refuses to suspend admins and requires a reason', async () => {
    await expect(admin.suspendUser('admin-001', 'Testing')).rejects.toMatchObject({ status: 400 });
    await expect(admin.suspendUser('student-mary', ' x ')).rejects.toMatchObject({ status: 400 });
  });

  it('hides a suspended tutor from search and booking', async () => {
    await admin.suspendUser('tutor-002', 'Identity documents failed checks');
    signInAs('student-mary');
    const page = await tutors.list();
    expect(page.content.some((t) => t.id === 'tutor-002')).toBe(false);
    await expect(tutors.get('tutor-002')).rejects.toMatchObject({ status: 404 });
    await expect(
      sessions.create({ tutorId: 'tutor-002', subject: 'English', scheduledAt: tomorrowAt(10) }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('lists featured tutors first', async () => {
    await admin.setTutorVerified('tutor-006', true);
    await admin.setTutorFeatured('tutor-006', true);
    signInAs('student-mary');
    const page = await tutors.list();
    const featuredIds = page.content.filter((t) => t.featured).map((t) => t.id);
    expect(page.content.slice(0, featuredIds.length).map((t) => t.id)).toEqual(featuredIds);
    expect(featuredIds).toContain('tutor-006');
  });

  it('only verifies tutors', async () => {
    const verified = await admin.setTutorVerified('tutor-006', true);
    expect(verified.verified).toBe(true);
    await expect(admin.setTutorVerified('student-mary', true)).rejects.toMatchObject({ status: 400 });
  });
});

describe('demo admin: tutor vetting', () => {
  it('seeds one incomplete and one ready-to-verify applicant', async () => {
    const users = await admin.listUsers();
    const peter = users.find((u) => u.id === 'tutor-005');
    const juliet = users.find((u) => u.id === 'tutor-006');
    expect(peter).toMatchObject({ verified: false, tutor: { availableDays: 0 } });
    expect(juliet?.verified).toBe(false);
    expect(juliet?.tutor?.availableDays).toBeGreaterThan(0);
  });

  it('refuses to verify an incomplete profile with the API wording', async () => {
    await expect(admin.setTutorVerified('tutor-005', true)).rejects.toMatchObject({
      status: 400,
      message: 'Profile incomplete: a bio of at least 40 characters, weekly availability, a passed course unit assessment.',
    });
    const tutor = getDb().tutors.find((t) => t.id === 'tutor-005');
    expect(tutor?.verified).toBe(false);
  });

  it('lists every missing item when nothing is filled in', async () => {
    const tutor = getDb().tutors.find((t) => t.id === 'tutor-006')!;
    tutor.bio = '';
    tutor.subjects = [];
    tutor.hourlyRate = 0;
    tutor.availability = [];
    tutor.assessedUnits = [];
    saveDb();
    await expect(admin.setTutorVerified('tutor-006', true)).rejects.toMatchObject({
      message:
        'Profile incomplete: a bio of at least 40 characters, at least one subject, an hourly rate, weekly availability, a passed course unit assessment.',
    });
  });

  it('only features verified tutors, and unverifying unfeatures', async () => {
    await expect(admin.setTutorFeatured('tutor-006', true)).rejects.toMatchObject({
      status: 400,
      message: 'Only verified tutors can be featured.',
    });
    const featured = await admin.setTutorFeatured('tutor-003', true);
    expect(featured.featured).toBe(true);
    const unverified = await admin.setTutorVerified('tutor-003', false);
    expect(unverified).toMatchObject({ verified: false, featured: false });
  });

  it('stores a change request, drops verified/featured, and clears the note on verify', async () => {
    await expect(admin.requestTutorChanges('tutor-003', '  ')).rejects.toMatchObject({ status: 400 });
    await expect(admin.requestTutorChanges('student-mary', 'Please add a bio')).rejects.toMatchObject({
      status: 400,
    });
    const flagged = await admin.requestTutorChanges('tutor-003', 'Please add a clearer photo.');
    expect(flagged).toMatchObject({
      verified: false,
      featured: false,
      vettingNote: 'Please add a clearer photo.',
    });
    expect(flagged.vettingNoteAt).not.toBeNull();
    const log = await admin.listAuditLog();
    expect(log[0]).toMatchObject({ action: 'TUTOR_CHANGES_REQUESTED', targetId: 'tutor-003' });

    const reverified = await admin.setTutorVerified('tutor-003', true);
    expect(reverified).toMatchObject({ verified: true, vettingNote: null, vettingNoteAt: null });
  });
});

describe('demo admin: wallet adjustments', () => {
  it('credits a user from the platform account', async () => {
    const platformBefore = walletOf('admin-001').availableBalance;
    const user = await admin.adjustWallet('student-mary', 2000, 'Goodwill credit');
    expect(user.wallet?.availableBalance).toBe(302000);
    expect(walletOf('admin-001').availableBalance).toBe(platformBefore - 2000);
    const legs = getDb().transactions.filter((t) => t.type === 'ADJUSTMENT');
    expect(legs.map((t) => t.amount).sort((a, b) => a - b)).toEqual([-2000, 2000]);
    expect(legs.every((t) => t.description === 'Adjustment: Goodwill credit')).toBe(true);
  });

  it('debits a user to the platform account', async () => {
    const platformBefore = walletOf('admin-001').availableBalance;
    const user = await admin.adjustWallet('tutor-001', -4000, 'Duplicate payout');
    expect(user.wallet?.availableBalance).toBe(50000);
    expect(walletOf('admin-001').availableBalance).toBe(platformBefore + 4000);
  });

  it('rejects credits the platform cannot cover and debits the user cannot cover', async () => {
    await expect(admin.adjustWallet('student-mary', 1_000_000, 'Too much')).rejects.toMatchObject({
      status: 400,
      message: 'Platform balance is too low for this credit.',
    });
    await expect(admin.adjustWallet('student-peace', -1000, 'No funds')).rejects.toMatchObject({
      status: 400,
    });
    await expect(admin.adjustWallet('student-mary', 0, 'Zero')).rejects.toMatchObject({ status: 400 });
    expect(getDb().transactions.some((t) => t.type === 'ADJUSTMENT')).toBe(false);
  });
});

describe('demo admin: cancel session', () => {
  it('cancels a requested booking with a full refund', async () => {
    const db = getDb();
    for (const tutor of db.tutors) {
      tutor.availability = WEEK_DAYS.map((day) => ({ day, enabled: true, start: '08:00', end: '21:00' }));
    }
    saveDb();
    signInAs('student-mary');
    const booked = await sessions.create({
      tutorId: 'tutor-002',
      subject: 'English',
      scheduledAt: tomorrowAt(11),
    });
    expect(walletOf('student-mary').availableBalance).toBe(300000 - (booked.fee ?? 0));

    signInAs('admin-001');
    const cancelled = await admin.cancelSession(booked.id, 'Tutor reported a family emergency');
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledBy).toBe('ADMIN');
    expect(cancelled.cancellationReason).toBe('Tutor reported a family emergency');
    expect(walletOf('student-mary').availableBalance).toBe(300000);
    expect(walletOf('student-mary').escrowBalance).toBe(0);

    await expect(admin.cancelSession(booked.id, 'Again')).rejects.toMatchObject({ status: 409 });
  });
});

describe('demo admin: reviews', () => {
  it('hiding a review removes it from the profile and the rating, restoring brings it back', async () => {
    // tutor-001 has visible reviews rated 5, 5 and 4.
    await admin.hideReview('review-004', 'Off-topic');
    signInAs('student-mary');
    let profile = await tutors.get('tutor-001');
    expect(profile.reviews.some((r) => r.id === 'review-004')).toBe(false);
    expect(profile.rating).toBe(5);
    expect(getDb().tutors.find((t) => t.id === 'tutor-001')?.reviewCount).toBe(2);

    signInAs('admin-001');
    const restored = await admin.restoreReview('review-004');
    expect(restored.hidden).toBe(false);
    signInAs('student-mary');
    profile = await tutors.get('tutor-001');
    expect(profile.reviews.some((r) => r.id === 'review-004')).toBe(true);
    expect(profile.rating).toBe(4.7);
  });
});

describe('demo announcements', () => {
  it('filters active announcements by the signed-in role', async () => {
    await admin.createAnnouncement({
      title: 'Tutor payouts this Friday',
      body: 'Payouts run early this week.',
      audience: 'TUTORS',
      tone: 'SUCCESS',
      expiresAt: null,
    });
    const studentsOnly = await admin.createAnnouncement({
      title: 'Student survey',
      body: 'Tell us how we are doing.',
      audience: 'STUDENTS',
      tone: 'INFO',
      expiresAt: null,
    });

    signInAs('tutor-001');
    const forTutor = await announcements.listActive();
    expect(forTutor.map((a) => a.audience).sort()).toEqual(['ALL', 'TUTORS']);

    signInAs('student-mary');
    const forStudent = await announcements.listActive();
    expect(forStudent.map((a) => a.title)).toContain('Student survey');
    expect(forStudent.some((a) => a.audience === 'TUTORS')).toBe(false);
    // The ended seeded announcement never shows.
    expect(forStudent.some((a) => !a.active)).toBe(false);

    signInAs('admin-001');
    await admin.endAnnouncement(studentsOnly.id);
    signInAs('student-mary');
    expect((await announcements.listActive()).some((a) => a.id === studentsOnly.id)).toBe(false);
  });
});

describe('demo admin: audit log and settings', () => {
  it('records every admin mutation', async () => {
    const before = (await admin.listAuditLog()).length;
    await admin.suspendUser('student-peace', 'Spam messages');
    await admin.setTutorVerified('tutor-006', true);
    await admin.updateSettings({ platformFeePercent: 12 });
    const log = await admin.listAuditLog();
    expect(log.length).toBe(before + 3);
    expect(log.slice(0, 3).map((e) => e.action)).toEqual(
      expect.arrayContaining(['USER_SUSPENDED', 'TUTOR_VERIFIED', 'SETTINGS_UPDATED']),
    );
    const suspension = log.find((e) => e.action === 'USER_SUSPENDED' && e.targetId === 'student-peace');
    expect(suspension).toMatchObject({ adminId: 'admin-001', targetLabel: 'Peace Atuhaire', details: 'Spam messages' });
  });

  it('applies the fee setting to new bookings', async () => {
    const settings = await admin.updateSettings({ platformFeePercent: 20 });
    expect(settings.platformFeePercent).toBe(20);
    await expect(admin.updateSettings({ platformFeePercent: 60 })).rejects.toMatchObject({ status: 400 });
    const db = getDb();
    for (const tutor of db.tutors) {
      tutor.availability = WEEK_DAYS.map((day) => ({ day, enabled: true, start: '08:00', end: '21:00' }));
    }
    saveDb();
    signInAs('student-mary');
    const booked = await sessions.create({ tutorId: 'tutor-002', subject: 'English', scheduledAt: tomorrowAt(9) });
    expect(getDb().escrows[booked.id]?.feePercent).toBe(20);
    signInAs('admin-001');
    const listed = (await admin.listSessions()).find((s) => s.id === booked.id);
    expect(listed?.platformFee).toBe(Math.round(((booked.fee ?? 0) * 20) / 100));
  });
});
