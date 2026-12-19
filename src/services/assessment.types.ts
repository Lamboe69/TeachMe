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

export interface AssessmentOverview {
  verified: boolean;
  passMark: number;
  minutes: number;
  /** True when a stand-in, not a real AI, writes and marks the quiz. */
  simulated: boolean;
  current: Assessment | null;
  /** Marked attempts, newest first. */
  history: Assessment[];
  units: AssessedUnit[];
  /** When a new attempt is allowed; null means now. */
  nextAttemptAt: string | null;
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
