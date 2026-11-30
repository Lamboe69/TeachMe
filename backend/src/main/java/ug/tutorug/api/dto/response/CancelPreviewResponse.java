package ug.tutorug.api.dto.response;

import ug.tutorug.api.util.CancellationPolicy;

/**
 * Returned by GET /api/sessions/{id}/cancel-preview.
 * Shows the exact financial impact before the user confirms cancellation.
 */
public record CancelPreviewResponse(
        /** "STUDENT" or "TUTOR" — who would be penalised. */
        String cancellingRole,
        long sessionFee,
        long penaltyAmount,
        long refundToStudent,
        long compensationToTutor,
        long platformCut,
        /** Only > 0 when the tutor cancels. */
        long tutorDebitAmount,
        boolean isFirstTimeGrace,
        /** "FAR" (>=24h), "MID" (6-24h), "CLOSE" (<6h) */
        String tier,
        /** Whether a mutual-cancel request is already pending from the other party. */
        boolean mutualCancelPending
) {
    public static CancelPreviewResponse from(
            String cancellingRole,
            CancellationPolicy.Preview p,
            boolean mutualCancelPending) {
        return new CancelPreviewResponse(
                cancellingRole,
                p.sessionFee(),
                p.penaltyAmount(),
                p.refundToStudent(),
                p.compensationToTutor(),
                p.platformCut(),
                p.tutorDebitAmount(),
                p.isFirstTimeGrace(),
                p.tier(),
                mutualCancelPending);
    }
}
