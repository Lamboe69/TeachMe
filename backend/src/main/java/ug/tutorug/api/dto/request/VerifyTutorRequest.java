package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotNull;

public record VerifyTutorRequest(
        @NotNull(message = "Choose whether the tutor is verified.")
        Boolean verified) {
}
