package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record PlatformWithdrawRequest(
        @NotNull(message = "Enter an amount.")
        @Min(value = 1000, message = "Minimum withdrawal is UGX 1,000.")
        Long amount,
        @NotBlank(message = "Enter the mobile money number.")
        String phone) {
}
