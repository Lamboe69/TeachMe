package ug.tutorug.api.domain;

public enum WalletTransactionType {
    TOP_UP,
    WITHDRAWAL,
    SESSION_PAYMENT,
    SESSION_EARNING,
    REFUND,
    CANCELLATION_PENALTY,
    CANCELLATION_COMPENSATION,
    PENALTY_DEBT,
    /** Platform ledger only: the TutorUG fee or penalty share credited to the platform account. */
    PLATFORM_FEE,
    /** Admin correction; always posted as two balancing legs (user and platform). */
    ADJUSTMENT
}
