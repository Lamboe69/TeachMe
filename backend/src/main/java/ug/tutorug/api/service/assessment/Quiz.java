package ug.tutorug.api.service.assessment;

import java.util.List;

/** A quiz with its answers. Stored as JSON; never sent whole to the tutor. */
public record Quiz(List<Mcq> mcqs, List<Written> written) {

    public static final int MCQ_COUNT = 7;
    public static final int WRITTEN_COUNT = 3;
    public static final int OPTION_COUNT = 4;

    /** {@code source} says where in the notes the question comes from, so an admin can check it. */
    public record Mcq(String id, String topic, String prompt, List<String> options, int correct,
            String source) {
    }

    public record Written(String id, String topic, String prompt, String markingGuide, String source) {
    }
}
