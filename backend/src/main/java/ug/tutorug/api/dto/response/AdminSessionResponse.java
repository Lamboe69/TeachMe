package ug.tutorug.api.dto.response;

public record AdminSessionResponse(
        String id,
        UserResponse student,
        TutorResponse tutor,
        String subject,
        String scheduledAt,
        String status,
        Long fee,
        long platformFee,
        String createdAt,
        String updatedAt,
        Integer durationMinutes,
        String cancelledBy,
        String cancellationReason,
        String disputedBy,
        String disputeReason,
        String disputeResolution) {
}
