package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body for asking a tutor to fix their profile before verification. */
public record RequestTutorChangesRequest(
        @NotBlank(message = "Write a note for the tutor.")
        @Size(min = 3, max = 500, message = "Use between 3 and 500 characters.")
        String note) {
}
