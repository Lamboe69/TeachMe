package ug.tutorug.api.service.assessment;

import java.util.List;

/** Writes a quiz from a tutor's lecture notes and marks the written answers. */
public interface AssessmentAi {

    record NotesFile(String contentType, byte[] content) {
    }

    record WrittenAnswer(Quiz.Written question, String answer) {
    }

    /** The notes cannot support a quiz; the message is safe to show the tutor. */
    class UnusableNotesException extends RuntimeException {
        public UnusableNotesException(String message) {
            super(message);
        }
    }

    /** The AI could not be reached or returned something unusable. Worth retrying. */
    class UnavailableException extends RuntimeException {
        public UnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    /** Every question must come from the notes, not from general knowledge of the unit. */
    Quiz writeQuiz(String unit, List<NotesFile> notes);

    Marks mark(String unit, List<WrittenAnswer> answers);

    /** True for the development stand-in, so results are never mistaken for real marking. */
    boolean simulated();
}
