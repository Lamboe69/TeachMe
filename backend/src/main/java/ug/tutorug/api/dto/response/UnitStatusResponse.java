package ug.tutorug.api.dto.response;

/** Where a tutor stands with one course unit. */
public record UnitStatusResponse(
        String unit,
        Status status,
        Integer score,
        /** When a quiz on this unit may be taken again; null means now. */
        String nextAttemptAt) {

    public enum Status {
        /** Listed by the tutor, quiz not passed yet. */
        NOT_PASSED,
        /** Passed; an admin still has to approve it. */
        WAITING,
        /** Students can see and book it. */
        VERIFIED,
        /** Passed, but an admin turned it down. */
        REJECTED
    }
}
