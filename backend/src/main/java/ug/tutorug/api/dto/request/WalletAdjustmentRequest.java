package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Signed amount: positive credits the user (from the platform), negative debits them. */
public record WalletAdjustmentRequest(
        @NotNull(message = "Enter an amount.")
        @Min(value = -10_000_000, message = "Adjustments are limited to UGX 10,000,000.")
        @Max(value = 10_000_000, message = "Adjustments are limited to UGX 10,000,000.")
        Long amount,
        @NotBlank(message = "Give a reason.")
        @Size(min = 3, max = 500, message = "Use between 3 and 500 characters.")
        String reason) {
}
