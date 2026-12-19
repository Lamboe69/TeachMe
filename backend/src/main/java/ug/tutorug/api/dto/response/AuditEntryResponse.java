package ug.tutorug.api.dto.response;

import ug.tutorug.api.domain.AuditLogEntry;

public record AuditEntryResponse(
        String id,
        String action,
        String adminId,
        String adminName,
        String targetType,
        String targetId,
        String targetLabel,
        String details,
        String createdAt) {

    public static AuditEntryResponse from(AuditLogEntry e) {
        return new AuditEntryResponse(
                e.getId(),
                e.getAction().name(),
                e.getAdminId(),
                e.getAdminName(),
                e.getTargetType(),
                e.getTargetId(),
                e.getTargetLabel(),
                e.getDetails(),
                e.getCreatedAt() == null ? null : e.getCreatedAt().toString());
    }
}
