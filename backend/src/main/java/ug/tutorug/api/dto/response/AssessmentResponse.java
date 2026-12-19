package ug.tutorug.api.dto.response;

import java.util.List;
import java.util.Map;

/** An attempt as its own tutor sees it: never the correct options or the marking guide. */
public record AssessmentResponse(
        String id,
        String unit,
        String status,
        String createdAt,
        String finishedAt,
        /** Server clock; null unless the quiz is running. */
        Long secondsLeft,
        Integer score,
        boolean simulated,
        List<Question> questions,
        Map<String, String> answers,
        String summary,
        List<String> topicsToReview,
        List<WrittenFeedback> writtenFeedback) {

    /** {@code options} is empty for questions that need a written answer. */
    public record Question(String id, String prompt, List<String> options) {
    }

    public record WrittenFeedback(String prompt, int marks, int outOf, String feedback) {
    }
}
