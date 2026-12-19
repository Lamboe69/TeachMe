package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record UnitDecisionRequest(
        @NotBlank(message = "Choose a course unit.") String unit,
        @NotNull(message = "Choose whether the unit is approved.") Boolean approved) {
}
