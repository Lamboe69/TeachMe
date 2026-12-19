/** A course unit passed in the entrance assessment. Students only see approved ones. */
export interface AssessedUnit {
  unit: string;
  score: number;
  passedAt: string;
  approved: boolean;
}

export type AssessmentStatus = 'PREPARING' | 'READY' | 'IN_PROGRESS' | 'SUBMITTED' | 'PASSED' | 'FAILED';

export interface AssessmentQuestion {
  id: string;
  prompt: string;
  /** Empty for questions that need a written answer. */
  options: string[];
}

/** One attempt, as its own tutor sees it. */
export interface Assessment {
  id: string;
  unit: string;
  status: AssessmentStatus;
  createdAt: string;
  finishedAt: string | null;
  /** By the server's clock; null unless the quiz is running. */
  secondsLeft: number | null;
  score: number | null;
  simulated: boolean;
  questions: AssessmentQuestion[];
  /** Question id → option index, or the written text. */
  answers: Record<string, string>;
  summary: string | null;
  topicsToReview: string[];
  writtenFeedback: { prompt: string; marks: number; outOf: number; feedback: string }[];
}

/** Where a tutor stands with one course unit. */
export interface UnitStatus {
  unit: string;
  /** WAITING: passed, not approved yet. REJECTED: passed, but an admin turned it down. */
  status: 'NOT_PASSED' | 'WAITING' | 'VERIFIED' | 'REJECTED';
  score: number | null;
  /** When a quiz on this unit may be taken again; null means now. */
  nextAttemptAt: string | null;
}

export interface AssessmentOverview {
  verified: boolean;
  passMark: number;
  minutes: number;
  /** True when a stand-in, not a real AI, writes and marks the quiz. */
  simulated: boolean;
  current: Assessment | null;
  /** Marked attempts, newest first. */
  history: Assessment[];
  /** One entry for every unit the tutor listed or was tested on. */
  units: UnitStatus[];
}

export interface AssessmentAnswers {
  answers: Record<string, string>;
  tabSwitches: number;
  pastes: number;
}

/** An attempt with everything an admin needs to check it. */
export interface AdminAssessment {
  id: string;
  unit: string;
  status: AssessmentStatus;
  createdAt: string;
  finishedAt: string | null;
  score: number | null;
  minutesTaken: number | null;
  tabSwitches: number;
  pastes: number;
  simulated: boolean;
  summary: string | null;
  /** The lecture notes the quiz was written from. */
  notes: { id: string; fileName: string; sizeBytes: number }[];
  /** source: where in the notes the question came from. */
  choices: { prompt: string; source: string; options: string[]; correct: number; chosen: number | null }[];
  written: { prompt: string; source: string; answer: string; marks: number | null; outOf: number; feedback: string | null }[];
}
