package ug.tutorug.api.dto.response;

import ug.tutorug.api.domain.Announcement;

public record AnnouncementResponse(
        String id,
        String title,
        String body,
        String audience,
        String tone,
        boolean active,
        String createdAt,
        String expiresAt,
        String createdByName) {

    public static AnnouncementResponse from(Announcement a) {
        return new AnnouncementResponse(
                a.getId(),
                a.getTitle(),
                a.getBody(),
                a.getAudience().name(),
                a.getTone().name(),
                a.isActive(),
                a.getCreatedAt() == null ? null : a.getCreatedAt().toString(),
                a.getExpiresAt() == null ? null : a.getExpiresAt().toString(),
                a.getCreatedByName());
    }
}
