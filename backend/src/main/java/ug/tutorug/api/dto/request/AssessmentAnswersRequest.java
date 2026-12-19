package ug.tutorug.api.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.Map;

/** Answers so far: option index for multiple choice, text for written questions. */
public record AssessmentAnswersRequest(
        @NotNull(message = "Send your answers.") Map<String, String> answers,
        @Min(0) @Max(10_000) int tabSwitches,
        @Min(0) @Max(10_000) int pastes) {
}
