import { beforeEach, describe, expect, it } from 'vitest';
import * as admin from './admin.service';
import * as assessments from './assessments.service';
import * as tutors from './tutors.service';
import { getDb, resetDb, saveDb } from './db';

const notes = [new File(['%PDF-1'], 'week1.pdf', { type: 'application/pdf' })];
const right = ['1', '0', '2', '3', '1', '0', '2'];
const long = 'word '.repeat(45);
const perfect = Object.fromEntries([...right.map((v, i) => [`m${i + 1}`, v]), ['w1', long], ['w2', long], ['w3', long]]) as Record<string, string>;

const signIn = (id: string) => {
  getDb().currentUserId = id;
  saveDb();
};

async function take(answers: Record<string, string>, unit = 'Organic Chemistry') {
  const ready = await assessments.prepare(unit, notes);
  const id = ready.current?.id ?? '';
  expect(ready.current?.questions).toEqual([]);
  const running = await assessments.start(id);
  expect(running.current?.questions).toHaveLength(10);
  return assessments.submit(id, { answers, tabSwitches: 1, pastes: 0 });
}

describe('demo tutor assessment', () => {
  beforeEach(() => {
    resetDb();
    signIn('tutor-005');
  });

  it('keeps a passing tutor hidden until an admin verifies them', async () => {
    const done = await take(perfect);
    expect(done.history[0]).toMatchObject({ status: 'PASSED', score: 90 });
    expect(done.units).toMatchObject([{ unit: 'Chemistry', status: 'NOT_PASSED' }, { unit: 'Mathematics' }, { unit: 'Organic Chemistry', status: 'WAITING' }]);

    const tutor = getDb().tutors.find((t) => t.id === 'tutor-005')!;
    tutor.bio = 'Third-year student who enjoys explaining difficult ideas.';
    tutor.availability = tutor.availability!.map((slot) => ({ ...slot, enabled: true }));
    saveDb();
    const adminId = getDb().users.find((u) => u.role === 'ADMIN')!.id;
    signIn('student-mary');
    await expect(tutors.get('tutor-005')).rejects.toMatchObject({ status: 404 });
    signIn(adminId);
    expect((await admin.listAssessments('tutor-005'))[0]).toMatchObject({ score: 90, tabSwitches: 1 });
    await admin.setTutorVerified('tutor-005', true);
    signIn('student-mary');
    const seen = await tutors.get('tutor-005');
    // Chemistry and Mathematics are listed but were never tested, so students do not see them.
    expect(seen.subjects).toEqual(['Organic Chemistry']);
    expect(seen.assessedUnits).toMatchObject([{ score: 90, approved: true }]);
    expect(seen.listedSubjects).toBeUndefined();

    signIn('tutor-005');
    expect((await take(perfect, 'Chemistry')).units[0]).toMatchObject({ unit: 'Chemistry', status: 'WAITING' });
    signIn(adminId);
    await admin.decideTutorUnit('tutor-005', 'Chemistry', true);
    await admin.decideTutorUnit('tutor-005', 'Organic Chemistry', false);
    signIn('student-mary');
    expect((await tutors.get('tutor-005')).subjects).toEqual(['Chemistry']);
  }, 20_000);

  it('cannot be passed on multiple choice alone, and waits 24 hours after a fail', async () => {
    const choicesOnly = Object.fromEntries(Object.entries(perfect).filter(([key]) => key.startsWith('m')));
    const failed = await take(choicesOnly);
    expect(failed.history[0]).toMatchObject({ status: 'FAILED', score: 49 });
    expect(failed.units.find((u) => u.unit === 'Organic Chemistry')?.nextAttemptAt).toEqual(expect.any(String));
    await expect(assessments.prepare('organic chemistry', notes)).rejects.toMatchObject({ status: 409 });
    // Only the failed unit has to wait.
    expect((await assessments.prepare('Physics', notes)).current?.status).toBe('READY');
  });
});
