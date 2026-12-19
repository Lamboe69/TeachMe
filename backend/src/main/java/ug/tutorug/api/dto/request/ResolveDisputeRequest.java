package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ResolveDisputeRequest(
        @NotBlank(message = "Choose an outcome.")
        @Pattern(regexp = "PAY_TUTOR|REFUND_STUDENT", message = "Choose PAY_TUTOR or REFUND_STUDENT.")
        String outcome,
        @Size(max = 1000, message = "Keep the note under 1,000 characters.")
        String note) {
}
