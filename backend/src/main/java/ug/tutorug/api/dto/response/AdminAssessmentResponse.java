package ug.tutorug.api.dto.response;

import java.util.List;

/** A started or finished attempt with everything an admin needs to check it. */
public record AdminAssessmentResponse(
        String id,
        String unit,
        String status,
        String createdAt,
        String finishedAt,
        Integer score,
        Integer minutesTaken,
        int tabSwitches,
        int pastes,
        boolean simulated,
        String summary,
        List<Document> notes,
        List<ChoiceAnswer> choices,
        List<WrittenAnswer> written) {

    public record Document(String id, String fileName, long sizeBytes) {
    }

    /** {@code source} is where in the notes the question came from. */
    public record ChoiceAnswer(String prompt, String source, List<String> options, int correct, Integer chosen) {
    }

    public record WrittenAnswer(String prompt, String source, String answer, Integer marks, int outOf, String feedback) {
    }
}
