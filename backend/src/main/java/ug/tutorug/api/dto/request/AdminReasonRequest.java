package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body for admin actions that need a recorded reason (suspend, cancel, hide review). */
public record AdminReasonRequest(
        @NotBlank(message = "Give a reason.")
        @Size(min = 3, max = 500, message = "Use between 3 and 500 characters.")
        String reason) {
}
