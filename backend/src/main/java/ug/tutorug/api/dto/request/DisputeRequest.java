package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DisputeRequest(
        @NotBlank(message = "Tell us what went wrong.")
        @Size(min = 10, max = 1000, message = "Describe the problem in 10 to 1,000 characters.")
        String reason) {
}
