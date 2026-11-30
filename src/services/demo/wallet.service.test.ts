import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM_FEE_PERCENT } from '@/app/config';
import { WEEK_DAYS } from '@/utils/availability';
import { getDb, resetDb, saveDb } from './db';
import * as sessions from './sessions.service';
import * as wallet from './wallet.service';

function openEveryDay() {
  const db = getDb();
  for (const tutor of db.tutors) {
    tutor.availability = WEEK_DAYS.map((day) => ({
      day,
      enabled: true,
      start: '08:00',
      end: '21:00',
    }));
  }
  saveDb();
}

function signInAs(userId: string) {
  const db = getDb();
  db.currentUserId = userId;
  saveDb();
}

function moveSessionIntoPast(sessionId: string) {
  const db = getDb();
  const session = db.sessions.find((entry) => entry.id === sessionId);
  if (session) {
    session.scheduledAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    saveDb();
  }
}

function tomorrowAt(hour: number): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

beforeEach(() => {
  resetDb();
  openEveryDay();
  signInAs('student-mary');
});

describe('demo wallet', () => {
  it('tops up and withdraws to mobile money', async () => {
    const before = await wallet.getWallet();
    expect(before.availableBalance).toBe(300000);

    const afterTopUp = await wallet.topUp({
      amount: 50000,
      phone: '+256 772 445 019',
      network: 'MTN',
    });
    expect(afterTopUp.availableBalance).toBe(350000);

    const afterWithdraw = await wallet.withdraw({
      amount: 20000,
      phone: '+256 772 445 019',
      network: 'AIRTEL',
    });
    expect(afterWithdraw.availableBalance).toBe(330000);

    const transactions = await wallet.listTransactions();
    expect(transactions[0]?.type).toBe('WITHDRAWAL');
    expect(transactions[0]?.amount).toBe(-20000);
  });

  it('rejects withdrawals larger than the available balance', async () => {
    await expect(
      wallet.withdraw({ amount: 400000, phone: '+256 772 445 019', network: 'MTN' }),
    ).rejects.toThrow(/available balance/i);
  });

  it('holds the session fee in escrow and refunds it on cancellation', async () => {
    const session = await sessions.create({
      tutorId: 'tutor-001',
      subject: 'Mathematics',
      scheduledAt: tomorrowAt(14),
      message: 'Quadratic equations please.',
    });

    const fee = session.fee ?? 0;
    const held = await wallet.getWallet();
    expect(held.availableBalance).toBe(300000 - fee);
    expect(held.escrowBalance).toBe(fee);

    const cancelled = await sessions.updateStatus(session.id, 'CANCELLED');
    expect(cancelled.status).toBe('CANCELLED');

    const refunded = await wallet.getWallet();
    expect(refunded.availableBalance).toBe(300000);
    expect(refunded.escrowBalance).toBe(0);
  });

  it('releases earnings to the tutor minus the platform fee on completion', async () => {
    const session = await sessions.create({
      tutorId: 'tutor-001',
      subject: 'Mathematics',
      scheduledAt: tomorrowAt(15),
    });

    const fee = session.fee ?? 0;
    const net = fee - Math.round((fee * PLATFORM_FEE_PERCENT) / 100);

    signInAs('tutor-001');
    await sessions.updateStatus(session.id, 'ACCEPTED');
    moveSessionIntoPast(session.id);
    const afterTutorConfirmation = await sessions.updateStatus(session.id, 'COMPLETED');
    expect(afterTutorConfirmation.status).toBe('ACCEPTED');
    expect(afterTutorConfirmation.tutorConfirmedAt).toBeTruthy();
    expect(afterTutorConfirmation.studentConfirmedAt).toBeNull();

    signInAs('student-mary');
    const completed = await sessions.updateStatus(session.id, 'COMPLETED');
    expect(completed.status).toBe('COMPLETED');
    expect(completed.studentConfirmedAt).toBeTruthy();

    signInAs('tutor-001');
    const tutorWallet = await wallet.getWallet();
    expect(tutorWallet.escrowBalance).toBe(0);
    expect(tutorWallet.availableBalance).toBe(54000 + net);

    signInAs('student-mary');
    const studentWallet = await wallet.getWallet();
    expect(studentWallet.escrowBalance).toBe(0);
    expect(studentWallet.availableBalance).toBe(300000 - fee);
  });
});
