package ug.tutorug.api.dto.response;

import java.util.List;

/**
 * Tutor view. Used for both the directory (with an empty {@code reviews} list)
 * and the profile page (with reviews embedded).
 */
public record TutorResponse(
        String id,
        String fullName,
        /** Only units the tutor has passed and an admin has approved. */
        List<String> subjects,
        String bio,
        long hourlyRate,
        Double rating,
        int reviewCount,
        int sessionCount,
        Integer yearsExperience,
        String location,
        String avatarUrl,
        List<AvailabilityResponse> availability,
        List<ReviewResponse> reviews,
        boolean verified,
        boolean featured,
        /** Units passed in the entrance assessment; separate from student ratings. */
        List<AssessedUnitResponse> assessedUnits,
        /** Every unit the tutor listed, passed or not; null unless the viewer is that tutor or an admin. */
        List<String> listedSubjects) {
}
