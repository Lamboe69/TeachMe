import { isPublic, publicView } from './tutors.service';
import { throwAppError } from '@/utils/apiError';
import { availabilityForDay, weekdayForDate } from '@/utils/availability';
import type { CreateSessionRequest, UpdateSessionStatusRequest } from '@/types/api';
import type { CancelPreview, Session, SessionStatus } from '@/types';
import { findTutorById, findUserById, getDb, makeSession, saveDb, toSafeUser } from './db';
import { holdSessionFunds, refundSessionFunds, releaseSessionEarnings, lookupWallet, cancelWithPenalty } from './wallet.service';
export { createChatTicket, listMessages, sendMessage } from './messages.service';

function delay(ms = 400): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function currentUserId(): string {
  const db = getDb();
  if (!db.currentUserId) {
    throwAppError(401, 'Your session has expired. Please sign in again.');
  }
  return db.currentUserId;
}

function participantIds(session: Session): string[] {
  return [session.student?.id, session.tutor?.id].filter(Boolean);
}

export async function listMine(): Promise<Session[]> {
  await delay(400);
  const userId = currentUserId();
  const db = getDb();
  return db.sessions
    .filter((session) => participantIds(session).includes(userId))
    .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
}

export async function get(id: string): Promise<Session> {
  await delay(300);
  const userId = currentUserId();
  const db = getDb();
  const session = db.sessions.find((entry) => entry.id === id);
  if (!session) {
    throwAppError(404, 'We could not find that session.');
  }
  if (!participantIds(session).includes(userId)) {
    throwAppError(403, 'You do not have permission to view this session.');
  }
  return session;
}

export async function create(payload: CreateSessionRequest): Promise<Session> {
  await delay(600);

  const userId = currentUserId();
  const db = getDb();
  const student = findUserById(userId);
  if (!student) {
    throwAppError(401, 'Your session has expired. Please sign in again.');
  }
  const tutor = findTutorById(payload.tutorId);
  if (!tutor || !isPublic(tutor)) {
    throwAppError(404, 'We could not find that tutor.');
  }
  if (tutor.id === student.id) {
    throwAppError(400, 'You cannot book a session with yourself.');
  }
  if (!publicView(tutor).subjects.some((unit) => unit.toLowerCase() === payload.subject.trim().toLowerCase())) {
    throwAppError(400, 'This tutor is not verified to teach that course unit.', {
      subject: 'Choose one of the tutor’s verified units.',
    });
  }

  const scheduled = new Date(payload.scheduledAt);
  if (Number.isNaN(scheduled.getTime())) {
    throwAppError(400, 'Please choose a valid date and time.', {
      scheduledAt: 'Please choose a valid date and time.',
    });
  }
  if (scheduled.getTime() <= Date.now()) {
    throwAppError(400, 'Please choose a date and time in the future.', {
      scheduledAt: 'Please choose a date and time in the future.',
    });
  }

  const hasAvailability = tutor.availability?.some((slot) => slot.enabled);
  if (!hasAvailability) {
    throwAppError(400, 'This tutor has not published any available times yet.', {
      scheduledAt: 'Booking opens once the tutor publishes their availability.',
    });
  }

  const availableTimes = availabilityForDay(
    tutor.availability,
    weekdayForDate(payload.scheduledAt.slice(0, 10)),
  );
  const requestedTime = payload.scheduledAt.slice(11, 16);
  if (!availableTimes.includes(requestedTime)) {
    throwAppError(400, 'That time is outside the tutor’s availability.', {
      scheduledAt: 'Choose a time the tutor has marked as available.',
    });
  }

  const duplicate = db.sessions.some(
    (session) =>
      session.tutor.id === tutor.id &&
      session.student.id === student.id &&
      session.status === 'REQUESTED' &&
      session.scheduledAt.slice(0, 16) === payload.scheduledAt.slice(0, 16),
  );
  if (duplicate) {
    throwAppError(409, 'You already have a pending request for that tutor at that time.');
  }

  const session = makeSession(
    toSafeUser(student),
    tutor,
    payload.subject.trim(),
    payload.scheduledAt,
    payload.message?.trim() ? payload.message.trim() : null,
    tutor.hourlyRate,
  );

  // Student pays from their wallet up front; TutorUG holds the money in escrow.
  holdSessionFunds(session);

  db.sessions.unshift(session);
  saveDb();
  return session;
}

const ALLOWED_TRANSITIONS: Record<string, SessionStatus[]> = {
  REQUESTED: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
};

export async function updateStatus(
  id: string,
  status: UpdateSessionStatusRequest['status'],
  reason?: string,
  cancellationReason?: string,
): Promise<Session> {
  await delay(500);

  const userId = currentUserId();
  const db = getDb();
  const session = db.sessions.find((entry) => entry.id === id);
  if (!session) throwAppError(404, 'We could not find that session.');

  const isTutor = session.tutor.id === userId;
  const isStudent = session.student.id === userId;
  if (!isTutor && !isStudent) throwAppError(403, 'You do not have permission to update this session.');

  const next = (status ?? '').toUpperCase() as SessionStatus;
  if (!['ACCEPTED', 'REJECTED', 'COMPLETED', 'CANCELLED'].includes(next))
    throwAppError(400, 'That session status is not supported.');

  if (next === 'ACCEPTED' || next === 'REJECTED') {
    if (!isTutor) throwAppError(403, 'Only the tutor can accept or decline a booking request.');
    if (session.status !== 'REQUESTED') throwAppError(409, 'This request has already been handled.');
  }

  if (next === 'CANCELLED' && session.status === 'COMPLETED')
    throwAppError(409, 'A completed session cannot be cancelled.');

  const allowed = ALLOWED_TRANSITIONS[session.status] ?? [];
  if (!allowed.includes(next))
    throwAppError(409, `This session cannot move from ${session.status.toLowerCase()} to ${next.toLowerCase()}.`);

  if (next === 'COMPLETED') {
    if (new Date(session.scheduledAt).getTime() > Date.now())
      throwAppError(400, 'You can only confirm after the scheduled session time.');
    const alreadyConfirmed = isTutor ? session.tutorConfirmedAt : session.studentConfirmedAt;
    if (alreadyConfirmed) throwAppError(409, 'You have already confirmed this session.');
    const now = new Date().toISOString();
    if (isTutor) session.tutorConfirmedAt = now;
    else session.studentConfirmedAt = now;
    session.updatedAt = now;
    if (session.studentConfirmedAt && session.tutorConfirmedAt) {
      session.status = 'COMPLETED';
      releaseSessionEarnings(session);
      // Keep the tutor's public session count in sync.
      const tutor = db.tutors.find((t) => t.id === session.tutor.id);
      if (tutor) tutor.sessionCount = (tutor.sessionCount ?? 0) + 1;
    }
    saveDb();
    return session;
  }

  session.status = next;
  session.updatedAt = new Date().toISOString();
  if (next === 'CANCELLED') {
    session.cancelledBy = userId;
    session.cancellationReason = cancellationReason ?? null;
    if (reason?.trim()) session.notes = reason.trim();
  }

  if (next === 'CANCELLED') {
    const wasAccepted = allowed.includes('COMPLETED'); // ACCEPTED allows COMPLETED
    if (wasAccepted) {
      const preview = await getCancelPreview(id);
      cancelWithPenalty(session, isTutor, preview.penaltyAmount,
        preview.refundToStudent, preview.compensationToTutor, preview.isFirstTimeGrace);
    } else {
      refundSessionFunds(session);
    }
  } else if (next === 'REJECTED') {
    refundSessionFunds(session);
  }

  saveDb();
  return session;
}

/** Returns penalty figures without actually cancelling. */
export async function getCancelPreview(id: string): Promise<CancelPreview> {
  await delay(200);
  const userId = currentUserId();
  const db = getDb();
  const session = db.sessions.find((s) => s.id === id);
  if (!session) throwAppError(404, 'We could not find that session.');
  if (session.status !== 'ACCEPTED') throwAppError(400, 'Preview only available for accepted sessions.');

  const isTutor = session.tutor.id === userId;
  const fee = session.fee ?? 0;
  const wallet = lookupWallet(userId);
  const priorCancels = wallet?.acceptedCancellationCount ?? 0;
  const grace = priorCancels === 0;

  const hoursUntil = (new Date(session.scheduledAt).getTime() - Date.now()) / 3_600_000;
  const tier: CancelPreview['tier'] = hoursUntil >= 24 ? 'FAR' : hoursUntil >= 6 ? 'MID' : 'CLOSE';
  const baseRate = tier === 'FAR' ? 0.05 : tier === 'MID' ? 0.10 : 0.15;

  const mutualCancelPending =
    !!session.mutualCancelRequestedBy &&
    session.mutualCancelRequestedBy !== userId;

  if (isTutor) {
    const rate = grace ? 0.05 : 0.10;
    const tutorDebit = Math.round(fee * rate);
    return {
      cancellingRole: 'TUTOR', sessionFee: fee, penaltyAmount: tutorDebit,
      refundToStudent: fee, compensationToTutor: 0, platformCut: 0,
      tutorDebitAmount: tutorDebit, isFirstTimeGrace: grace, tier, mutualCancelPending,
    };
  }

  const rate = grace ? baseRate / 2 : baseRate;
  const penalty = Math.round(fee * rate);
  const toTutor = Math.round(penalty * 2 / 3);
  const toPlatform = penalty - toTutor;
  return {
    cancellingRole: 'STUDENT', sessionFee: fee, penaltyAmount: penalty,
    refundToStudent: fee - penalty, compensationToTutor: toTutor, platformCut: toPlatform,
    tutorDebitAmount: 0, isFirstTimeGrace: grace, tier, mutualCancelPending,
  };
}

/** Request or accept a mutual (no-penalty) cancellation. */
export async function requestMutualCancel(id: string, cancellationReason?: string): Promise<Session> {
  await delay(400);
  const userId = currentUserId();
  const db = getDb();
  const session = db.sessions.find((s) => s.id === id);
  if (!session) throwAppError(404, 'We could not find that session.');
  if (!['ACCEPTED', 'REQUESTED'].includes(session.status))
    throwAppError(400, 'Mutual cancellation is only available for active sessions.');
  if (session.mutualCancelRequestedBy === userId)
    throwAppError(409, 'You already requested a mutual cancellation. Waiting for the other party.');

  const now = new Date().toISOString();
  const otherRequested = session.mutualCancelRequestedBy && session.mutualCancelRequestedBy !== userId;

  if (otherRequested) {
    session.status = 'CANCELLED';
    session.cancelledBy = 'MUTUAL';
    session.cancellationReason = cancellationReason ?? 'MUTUAL_AGREEMENT';
    session.notes = 'Cancelled by mutual agreement — no penalty applied.';
    session.updatedAt = now;
    refundSessionFunds(session);
  } else {
    session.mutualCancelRequestedBy = userId;
    session.updatedAt = now;
  }
  saveDb();
  return session;
}

/** Report a problem with a session that has started; the fee stays held for admin review. */
export async function raiseDispute(id: string, reason: string): Promise<Session> {
  await delay(400);
  const userId = currentUserId();
  const db = getDb();
  const session = db.sessions.find((s) => s.id === id);
  if (!session) throwAppError(404, 'We could not find that session.');
  if (!participantIds(session).includes(userId))
    throwAppError(403, 'You do not have permission to view this session.');
  if (session.status === 'DISPUTED') throwAppError(409, 'This session is already under review.');
  if (session.status !== 'ACCEPTED')
    throwAppError(409, 'Only an accepted session that has not been settled can be disputed.');
  if (new Date(session.scheduledAt).getTime() > Date.now())
    throwAppError(400, 'You can report a problem once the session start time has passed.');
  const text = reason.trim();
  if (text.length < 10) throwAppError(400, 'Tell us what went wrong (at least 10 characters).');

  const now = new Date().toISOString();
  session.status = 'DISPUTED';
  session.disputedBy = userId;
  session.disputedAt = now;
  session.disputeReason = text.slice(0, 1000);
  session.updatedAt = now;
  saveDb();
  return session;
}

export async function addNote(id: string, note: string): Promise<Session> {
  await delay(300);
  const userId = currentUserId();
  const db = getDb();
  const session = db.sessions.find((entry) => entry.id === id);
  if (!session) throwAppError(404, 'We could not find that session.');
  if (session.tutor.id !== userId) {
    throwAppError(403, 'Only the tutor can add notes to a session.');
  }
  session.notes = note.trim();
  session.updatedAt = new Date().toISOString();
  saveDb();
  return session;
}
