package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record UpdateSettingsRequest(
        @NotNull(message = "Enter the platform fee.")
        @Min(value = 0, message = "The platform fee must be between 0% and 50%.")
        @Max(value = 50, message = "The platform fee must be between 0% and 50%.")
        Integer platformFeePercent) {
}
