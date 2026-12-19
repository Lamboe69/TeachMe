import { throwAppError } from '@/utils/apiError';
import type { AdminAssessment, Assessment, AssessmentAnswers, AssessmentOverview, UnitStatus } from '../assessment.types';
import type { TutorSummary } from '@/types';
import { createId, findTutorById, getDb, saveDb, type DemoAssessment } from './db';

/**
 * In-browser version of the tutor assessment. Same rules as the API, but no AI
 * is involved: questions are samples and written answers are marked by length.
 */
const PASS_MARK = 70;
const MINUTES = 20;
const SAMPLE = 'Sample question, not from the notes';
const RETRY_MS = 24 * 60 * 60 * 1000;

const CHOICES: { prompt: string; options: string[]; correct: number; topic: string }[] = [
  { topic: 'Averages', prompt: 'What is the mean of 4, 8 and 12?', options: ['6', '8', '10', '24'], correct: 1 },
  { topic: 'Percentages', prompt: 'A test score rises from 50 to 60. What is the percentage increase?', options: ['20%', '10%', '12%', '60%'], correct: 0 },
  { topic: 'Units', prompt: 'How many minutes are there in 2.5 hours?', options: ['125', '205', '150', '250'], correct: 2 },
  { topic: 'Equations', prompt: 'Solve 3x + 6 = 21.', options: ['x = 9', 'x = 7', 'x = 3', 'x = 5'], correct: 3 },
  { topic: 'Graphs', prompt: 'On a distance–time graph, what does a horizontal line show?', options: ['Constant speed', 'The object is not moving', 'Constant acceleration', 'The object is returning'], correct: 1 },
  { topic: 'Logic', prompt: 'All A are B. X is an A. What must be true?', options: ['X is a B', 'X is not a B', 'All B are A', 'Nothing can be said'], correct: 0 },
  { topic: 'Feedback', prompt: 'Which feedback helps a student most?', options: ['“Wrong”', '“Good”', '“Your method is right; recheck the sign in line 3”', '“Try harder”'], correct: 2 },
];

const writtenPrompts = (unit: string) => [
  `Explain the most important idea in ${unit} to a student who is struggling with it.`,
  `Describe a mistake students often make in ${unit} and how you would help them correct it.`,
  `Give a typical exam question from ${unit} and work through it step by step.`,
];

const delay = (ms = 300) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

function currentTutor() {
  const tutor = findTutorById(getDb().currentUserId ?? '');
  if (!tutor) throwAppError(403, 'Only tutors take the assessment.');
  return tutor;
}

const mine = () => {
  const id = currentTutor().id;
  return (getDb().assessments ?? []).filter((a) => a.tutorId === id);
};

function owned(id: string): DemoAssessment {
  const found = mine().find((a) => a.id === id);
  if (!found) throwAppError(404, 'We could not find that quiz.');
  return found;
}

const expiresAt = (a: DemoAssessment) => new Date(a.startedAt ?? 0).getTime() + MINUTES * 60_000;

function writtenMark(answer: string | undefined) {
  const words = (answer ?? '').trim().split(/\s+/).filter(Boolean).length;
  const marks = words >= 40 ? 8 : words >= 20 ? 6 : words >= 8 ? 3 : 0;
  return {
    marks,
    feedback: words ? `Simulated mark, based only on the length of the answer (${words} words).` : 'No answer given.',
  };
}

function toTutor(a: DemoAssessment): Assessment {
  const running = a.status === 'IN_PROGRESS';
  const marked = a.score !== null;
  return {
    id: a.id,
    unit: a.unit,
    status: a.status,
    createdAt: a.createdAt,
    finishedAt: a.finishedAt,
    secondsLeft: running ? Math.max(0, Math.floor((expiresAt(a) - Date.now()) / 1000)) : null,
    score: a.score,
    simulated: true,
    questions: running
      ? [
          ...CHOICES.map((q, i) => ({ id: `m${i + 1}`, prompt: q.prompt, options: q.options })),
          ...writtenPrompts(a.unit).map((prompt, i) => ({ id: `w${i + 1}`, prompt, options: [] })),
        ]
      : [],
    answers: running ? a.answers : {},
    summary: marked ? 'Simulated marking: no AI read these answers.' : null,
    topicsToReview: marked ? CHOICES.filter((q, i) => a.answers[`m${i + 1}`] !== String(q.correct)).map((q) => q.topic) : [],
    writtenFeedback: marked
      ? writtenPrompts(a.unit).map((prompt, i) => ({ prompt, outOf: 10, ...writtenMark(a.answers[`w${i + 1}`]) }))
      : [],
  };
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** 24 hours after the latest failed attempt at this unit, or null when that is past. */
function nextAttemptAt(attempts: DemoAssessment[], unit: string): string | null {
  const retry = Math.max(0, ...attempts.filter((a) => a.status === 'FAILED' && same(a.unit, unit)).map((a) => new Date(a.finishedAt ?? 0).getTime() + RETRY_MS));
  return retry > Date.now() ? new Date(retry).toISOString() : null;
}

function unitStatuses(tutor: TutorSummary, attempts: DemoAssessment[]): UnitStatus[] {
  const units: UnitStatus[] = (tutor.assessedUnits ?? [])
    .filter((u) => tutor.subjects.some((s) => same(s, u.unit)))
    .map((u) => ({ unit: u.unit, status: tutor.verified && u.approved ? 'VERIFIED' : 'WAITING', score: u.score, nextAttemptAt: null }));
  const waiting = attempts.map((a) => a.unit).filter((unit) => nextAttemptAt(attempts, unit));
  for (const unit of [...tutor.subjects, ...waiting]) {
    if (units.some((u) => same(u.unit, unit))) continue;
    // A pass is only ever removed by an admin.
    const last = attempts.find((a) => same(a.unit, unit) && a.score !== null);
    units.push({ unit, status: last?.status === 'PASSED' ? 'REJECTED' : 'NOT_PASSED', score: null, nextAttemptAt: nextAttemptAt(attempts, unit) });
  }
  return units.sort((a, b) => a.unit.localeCompare(b.unit));
}

function overview(): AssessmentOverview {
  const tutor = currentTutor();
  const attempts = mine();
  const current = attempts.find((a) => a.score === null);
  return {
    verified: Boolean(tutor.verified),
    passMark: PASS_MARK,
    minutes: MINUTES,
    simulated: true,
    current: current ? toTutor(current) : null,
    history: attempts.filter((a) => a.score !== null).map(toTutor),
    units: unitStatuses(tutor, attempts),
  };
}

export async function getOverview(): Promise<AssessmentOverview> {
  await delay();
  return overview();
}

export async function prepare(rawUnit: string, notes: File[]): Promise<AssessmentOverview> {
  await delay(900);
  const unit = rawUnit.trim().replace(/\s+/g, ' ');
  if (unit.length < 3) throwAppError(400, 'Enter the course unit name.', { unit: 'Use between 3 and 120 characters.' });
  if (!notes.length) throwAppError(400, 'Upload your lecture notes for this unit.', { notes: 'Upload your lecture notes for this unit.' });
  const state = overview();
  if (state.current) throwAppError(409, 'Finish the quiz you already have first.');
  if (nextAttemptAt(mine(), unit)) throwAppError(409, `You can try ${unit} again 24 hours after your last attempt.`);
  if (currentTutor().assessedUnits?.some((u) => u.approved && same(u.unit, unit))) {
    throwAppError(409, `You have already passed the assessment for ${unit}. If students cannot see it, add it to the course units on your profile.`);
  }
  const db = getDb();
  db.assessments = [
    {
      id: createId('assessment'),
      tutorId: currentTutor().id,
      unit,
      notes: notes.map((f, i) => ({ id: createId(`notes-${i}`), fileName: f.name, sizeBytes: f.size })),
      status: 'READY',
      createdAt: new Date().toISOString(),
      startedAt: null,
      finishedAt: null,
      score: null,
      answers: {},
      tabSwitches: 0,
      pastes: 0,
    },
    ...(db.assessments ?? []),
  ];
  saveDb();
  return overview();
}

export async function start(id: string): Promise<AssessmentOverview> {
  await delay();
  const a = owned(id);
  if (a.status === 'READY') {
    a.status = 'IN_PROGRESS';
    a.startedAt = new Date().toISOString();
    saveDb();
  }
  return overview();
}

export async function discard(id: string): Promise<AssessmentOverview> {
  await delay();
  if (owned(id).status !== 'READY') throwAppError(409, 'A quiz can only be discarded before it starts.');
  const db = getDb();
  db.assessments = (db.assessments ?? []).filter((a) => a.id !== id);
  saveDb();
  return overview();
}

function store(a: DemoAssessment, payload: AssessmentAnswers) {
  a.answers = { ...payload.answers };
  a.tabSwitches = Math.max(a.tabSwitches, payload.tabSwitches);
  a.pastes = Math.max(a.pastes, payload.pastes);
}

const late = (a: DemoAssessment) => Date.now() > expiresAt(a) + 15_000;

export async function saveAnswers(id: string, payload: AssessmentAnswers): Promise<void> {
  const a = owned(id);
  if (a.status !== 'IN_PROGRESS' || late(a)) throwAppError(409, 'Time is up: these answers were not saved.');
  store(a, payload);
  saveDb();
}

export async function submit(id: string, payload: AssessmentAnswers): Promise<AssessmentOverview> {
  await delay(900);
  const a = owned(id);
  if (a.status !== 'IN_PROGRESS') return overview();
  if (!late(a)) store(a, payload);
  const correct = CHOICES.filter((q, i) => a.answers[`m${i + 1}`] === String(q.correct)).length;
  const written = [1, 2, 3].reduce((sum, n) => sum + writtenMark(a.answers[`w${n}`]).marks, 0);
  // 49 for multiple choice and 51 for writing, so guessing alone can never pass.
  a.score = correct * 7 + Math.round((written * 51) / 30);
  a.finishedAt = new Date(Math.min(Date.now(), expiresAt(a))).toISOString();
  a.status = a.score >= PASS_MARK ? 'PASSED' : 'FAILED';
  if (a.status === 'PASSED') {
    const tutor = currentTutor();
    const isUnit = (value: string) => same(value, a.unit);
    const units = tutor.assessedUnits ?? [];
    if (!units.some((u) => u.approved && isUnit(u.unit))) {
      tutor.assessedUnits = [
        ...units.filter((u) => !isUnit(u.unit)),
        { unit: a.unit, score: a.score, passedAt: a.finishedAt, approved: false },
      ];
    }
    if (!tutor.subjects.some(isUnit)) tutor.subjects = [...tutor.subjects, a.unit];
  }
  saveDb();
  return overview();
}

/** Used by the demo admin service, which checks the role. */
export function adminAssessments(tutorId: string): AdminAssessment[] {
  return (getDb().assessments ?? []).filter((a) => a.tutorId === tutorId && a.startedAt).map((a) => ({
    id: a.id,
    unit: a.unit,
    status: a.status,
    createdAt: a.createdAt,
    finishedAt: a.finishedAt,
    score: a.score,
    minutesTaken: a.finishedAt ? Math.ceil((new Date(a.finishedAt).getTime() - new Date(a.startedAt ?? 0).getTime()) / 60_000) : null,
    tabSwitches: a.tabSwitches,
    pastes: a.pastes,
    simulated: true,
    summary: a.score === null ? null : 'Simulated marking: no AI read these answers.',
    notes: a.notes,
    choices: CHOICES.map((q, i) => ({
      prompt: q.prompt,
      source: SAMPLE,
      options: q.options,
      correct: q.correct,
      chosen: a.answers[`m${i + 1}`] === undefined ? null : Number(a.answers[`m${i + 1}`]),
    })),
    written: writtenPrompts(a.unit).map((prompt, i) => {
      const answer = a.answers[`w${i + 1}`] ?? '';
      const mark = a.score === null ? null : writtenMark(answer);
      return { prompt, source: SAMPLE, answer, marks: mark?.marks ?? null, outOf: 10, feedback: mark?.feedback ?? null };
    }),
  }));
}
