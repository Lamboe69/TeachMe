package ug.tutorug.api.service.assessment;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Development stand-in used when {@code app.ai.provider=stand-in}. It does
 * not read the notes: it asks the same sample questions for every unit and marks
 * written answers by length only, so the flow can be tried without an API key. Every result is labelled as simulated.
 */
@Component
@ConditionalOnProperty(name = "app.ai.provider", havingValue = "stand-in")
public class StandInAssessmentAi implements AssessmentAi {

    private static final String SOURCE = "Sample question, not from the notes";

    private record Sample(String topic, String prompt, String right, String... wrong) {
    }

    private static final List<Sample> BANK = List.of(
            new Sample("Checking understanding", "A student says “I get it” but cannot start the next problem. What should you do first?",
                    "Ask them to talk through their first step", "Move on to the next topic", "Give them the full solution", "End the session early"),
            new Sample("Averages", "What is the mean of 4, 8 and 12?", "8", "6", "10", "24"),
            new Sample("Percentages", "A test score rises from 50 to 60. What is the percentage increase?", "20%", "10%", "12%", "60%"),
            new Sample("Evidence", "Which of these best supports a scientific claim?",
                    "Repeated results from a controlled experiment", "A popular opinion", "One unrecorded observation", "An advertisement"),
            new Sample("Graphs", "On a distance–time graph, what does a horizontal line show?",
                    "The object is not moving", "Constant speed", "Constant acceleration", "The object is returning"),
            new Sample("Units", "How many minutes are there in 2.5 hours?", "150", "125", "205", "250"),
            new Sample("Feedback", "Which feedback helps a student most?",
                    "“Your method is right; recheck the sign in line 3”", "“Wrong”", "“Good”", "“Try harder”"),
            new Sample("Logic", "All A are B. X is an A. What must be true?", "X is a B", "X is not a B", "All B are A", "Nothing can be said"),
            new Sample("Equations", "Solve 3x + 6 = 21.", "x = 5", "x = 9", "x = 7", "x = 3"),
            new Sample("Referencing", "Why do we cite sources in coursework?",
                    "To credit ideas and let readers check them", "To make it longer", "To hide mistakes", "Only because it looks neat"));

    @Override
    public Quiz writeQuiz(String unit, List<NotesFile> notes) {
        List<Sample> samples = new ArrayList<>(BANK);
        Collections.shuffle(samples);
        List<Quiz.Mcq> mcqs = new ArrayList<>();
        for (int i = 0; i < Quiz.MCQ_COUNT; i++) {
            Sample s = samples.get(i);
            List<String> options = new ArrayList<>(List.of(s.wrong()));
            options.add(s.right());
            Collections.shuffle(options);
            mcqs.add(new Quiz.Mcq("m" + (i + 1), s.topic(), s.prompt(), options, options.indexOf(s.right()), SOURCE));
        }
        List<Quiz.Written> written = List.of(
                new Quiz.Written("w1", "Explaining", "Explain the most important idea in " + unit
                        + " to a student who is struggling with it.", "Clear, correct, uses an example.", SOURCE),
                new Quiz.Written("w2", "Common mistakes", "Describe a mistake students often make in " + unit
                        + " and how you would help them correct it.", "A real mistake, why it happens, a fix.", SOURCE),
                new Quiz.Written("w3", "Problem solving", "Give a typical exam question from " + unit
                        + " and work through it step by step.", "A suitable question and a correct method.", SOURCE));
        return new Quiz(mcqs, written);
    }

    @Override
    public Marks mark(String unit, List<WrittenAnswer> answers) {
        List<Marks.WrittenMark> marks = answers.stream().map(a -> {
            int words = a.answer().isBlank() ? 0 : a.answer().trim().split("\\s+").length;
            int awarded = words >= 40 ? 8 : words >= 20 ? 6 : words >= 8 ? 3 : 0;
            return new Marks.WrittenMark(a.question().id(), awarded,
                    "Simulated mark, based only on the length of the answer (" + words + " words).");
        }).toList();
        return new Marks(marks, "Simulated marking: no AI read these answers.");
    }

    @Override
    public boolean simulated() {
        return true;
    }
}
