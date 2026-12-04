package ug.tutorug.api.util;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;

/**
 * All penalty maths live here so the same numbers are used by the
 * preview endpoint (shown to the user before they confirm) and the
 * actual cancellation logic.
 *
 * <p>Time tiers (hours until session start):
 * <ul>
 *   <li>&gt;= 24 h  → 5 % penalty</li>
 *   <li>6 – 24 h   → 10 % penalty</li>
 *   <li>&lt; 6 h   → 15 % penalty</li>
 * </ul>
 *
 * <p>First-time grace: the very first accepted-session cancellation a user
 * ever makes is charged at half the normal rate.
 */
public final class CancellationPolicy {

    /** Student penalty rates by time tier (fraction of session fee). */
    private static final double TIER_FAR   = 0.05;   // >= 24 h
    private static final double TIER_MID   = 0.10;   // 6 – 24 h
    private static final double TIER_CLOSE = 0.15;   // < 6 h

    /** Share of the student penalty that goes to the tutor as compensation. */
    private static final double TUTOR_SHARE_OF_PENALTY = 2.0 / 3.0; // ~67 %

    /** Flat tutor penalty rate (charged from tutor's own wallet). */
    private static final double TUTOR_PENALTY_RATE = 0.10;

    private CancellationPolicy() {}

    public record Preview(
            long sessionFee,
            long penaltyAmount,
            long refundToStudent,
            long compensationToTutor,
            long platformCut,
            long tutorDebitAmount,   // only set when tutor cancels
            boolean isFirstTimeGrace,
            String tier              // "FAR" | "MID" | "CLOSE"
    ) {}

    /**
     * Calculate what happens when the STUDENT cancels an accepted session.
     *
     * @param fee                    session fee in UGX
     * @param scheduledAt            wall-clock session start
     * @param zone                   app time zone
     * @param priorAcceptedCancels   how many accepted sessions this student has cancelled before
     */
    public static Preview studentCancel(
            long fee,
            LocalDateTime scheduledAt,
            ZoneId zone,
            int priorAcceptedCancels) {

        double rate = tierRate(scheduledAt, zone);
        String tier = tierLabel(scheduledAt, zone);
        boolean grace = priorAcceptedCancels == 0;
        if (grace) rate = rate / 2.0;

        long penalty   = Math.round(fee * rate);
        long toTutor   = Math.round(penalty * TUTOR_SHARE_OF_PENALTY);
        long toPlatform = penalty - toTutor;
        long refund    = fee - penalty;

        return new Preview(fee, penalty, refund, toTutor, toPlatform, 0, grace, tier);
    }

    /**
     * Calculate what happens when the TUTOR cancels an accepted session.
     * The student always gets a full refund; the tutor is charged separately.
     *
     * @param fee                    session fee in UGX
     * @param scheduledAt            wall-clock session start
     * @param zone                   app time zone
     * @param priorAcceptedCancels   how many accepted sessions this tutor has cancelled before
     */
    public static Preview tutorCancel(
            long fee,
            LocalDateTime scheduledAt,
            ZoneId zone,
            int priorAcceptedCancels) {

        double rate = TUTOR_PENALTY_RATE;
        String tier = tierLabel(scheduledAt, zone);
        boolean grace = priorAcceptedCancels == 0;
        if (grace) rate = rate / 2.0;

        long tutorDebit = Math.round(fee * rate);

        return new Preview(fee, tutorDebit, fee, 0, 0, tutorDebit, grace, tier);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private static final long FAR_SECONDS = 24 * 3600L;
    private static final long MID_SECONDS = 6 * 3600L;

    private static double tierRate(LocalDateTime scheduledAt, ZoneId zone) {
        long seconds = secondsUntil(scheduledAt, zone);
        if (seconds >= FAR_SECONDS) return TIER_FAR;
        if (seconds >= MID_SECONDS) return TIER_MID;
        return TIER_CLOSE;
    }

    private static String tierLabel(LocalDateTime scheduledAt, ZoneId zone) {
        long seconds = secondsUntil(scheduledAt, zone);
        if (seconds >= FAR_SECONDS) return "FAR";
        if (seconds >= MID_SECONDS) return "MID";
        return "CLOSE";
    }

    private static long secondsUntil(LocalDateTime scheduledAt, ZoneId zone) {
        Instant sessionInstant = scheduledAt.atZone(zone).toInstant();
        return Duration.between(Instant.now(), sessionInstant).getSeconds();
    }
}
