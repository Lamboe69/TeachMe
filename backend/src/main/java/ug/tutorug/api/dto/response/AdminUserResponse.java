package ug.tutorug.api.dto.response;

import java.util.List;

public record AdminUserResponse(
        String id,
        String fullName,
        String email,
        String role,
        String avatarUrl,
        String createdAt,
        long sessionCount,
        WalletResponse wallet,
        String phone,
        String bio,
        boolean suspended,
        String suspendedReason,
        String suspendedAt,
        boolean verified,
        boolean featured,
        TutorSummary tutor,
        String vettingNote,
        String vettingNoteAt) {

    /** Tutor profile facts for the admin user views; null for non-tutors. */
    public record TutorSummary(
            List<String> subjects,
            long hourlyRate,
            Double rating,
            int reviewCount,
            String location,
            Integer yearsExperience,
            int availableDays,
            List<AssessedUnitResponse> assessedUnits) {
    }
}
