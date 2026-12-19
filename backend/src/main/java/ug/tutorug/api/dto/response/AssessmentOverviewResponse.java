package ug.tutorug.api.dto.response;

import java.util.List;

/** Everything the tutor's assessment page needs. */
public record AssessmentOverviewResponse(
        boolean verified,
        int passMark,
        int minutes,
        boolean simulated,
        /** The attempt still in play, or null. */
        AssessmentResponse current,
        /** Finished attempts, newest first. */
        List<AssessmentResponse> history,
        List<AssessedUnitResponse> units,
        /** When a new attempt is allowed; null means now. */
        String nextAttemptAt) {
}
