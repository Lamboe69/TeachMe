package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ug.tutorug.api.domain.AnnouncementAudience;
import ug.tutorug.api.domain.AnnouncementTone;

public record CreateAnnouncementRequest(
        @NotBlank(message = "Enter a title.")
        @Size(min = 3, max = 120, message = "Use between 3 and 120 characters.")
        String title,
        @NotBlank(message = "Enter a message.")
        @Size(min = 3, max = 1000, message = "Use between 3 and 1,000 characters.")
        String body,
        @NotNull(message = "Choose an audience.")
        AnnouncementAudience audience,
        @NotNull(message = "Choose a tone.")
        AnnouncementTone tone,
        /** ISO instant (or local date-time in the platform time zone); null runs until ended. */
        String expiresAt) {
}
