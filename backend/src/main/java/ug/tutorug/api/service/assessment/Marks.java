package ug.tutorug.api.service.assessment;

import java.util.List;

/** The result of marking the three written answers. */
public record Marks(List<WrittenMark> written, String summary) {

    public static final int OUT_OF = 10;

    public record WrittenMark(String questionId, int marks, String feedback) {
    }
}
