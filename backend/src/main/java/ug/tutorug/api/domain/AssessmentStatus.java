package ug.tutorug.api.domain;

public enum AssessmentStatus {
    /** The quiz is being written. */
    PREPARING,
    /** Quiz written; the clock starts when the tutor presses Start. */
    READY,
    IN_PROGRESS,
    /** Answers are locked in and waiting to be marked. */
    SUBMITTED,
    PASSED,
    FAILED,
    /** Thrown away before it was started (wrong unit or unusable notes). */
    DISCARDED
}
