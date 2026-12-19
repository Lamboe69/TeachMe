package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotNull;

public record FeatureTutorRequest(
        @NotNull(message = "Choose whether the tutor is featured.")
        Boolean featured) {
}
