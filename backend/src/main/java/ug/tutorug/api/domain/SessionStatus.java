package ug.tutorug.api.domain;

/**
 * Lifecycle of a tutoring session.
 *
 * <p>{@code REQUESTED -> ACCEPTED -> COMPLETED}, with {@code CANCELLED} and
 * {@code REJECTED} as terminal outcomes. An accepted session whose outcome is
 * contested moves to {@code DISPUTED}: the fee stays in escrow until an admin
 * resolves it to {@code COMPLETED} (tutor paid) or {@code CANCELLED} (refund). The backend is the authority on which
 * transitions are allowed (see {@code SessionService}).
 */
public enum SessionStatus {
    REQUESTED,
    ACCEPTED,
    COMPLETED,
    CANCELLED,
    REJECTED,
    DISPUTED
}
