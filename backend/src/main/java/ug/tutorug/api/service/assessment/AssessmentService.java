package ug.tutorug.api.service.assessment;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import ug.tutorug.api.domain.AssessedUnit;
import org.springframework.web.multipart.MultipartFile;
import ug.tutorug.api.domain.Assessment;
import ug.tutorug.api.domain.AssessmentDocument;
import ug.tutorug.api.domain.AssessmentStatus;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.dto.request.AssessmentAnswersRequest;
import ug.tutorug.api.dto.response.AdminAssessmentResponse;
import ug.tutorug.api.dto.response.AssessmentOverviewResponse;
import ug.tutorug.api.dto.response.AssessmentResponse;
import ug.tutorug.api.dto.response.UnitStatusResponse;
import ug.tutorug.api.dto.response.UnitStatusResponse.Status;
import ug.tutorug.api.error.ApiException;
import ug.tutorug.api.repository.AssessmentDocumentRepository;
import ug.tutorug.api.repository.AssessmentRepository;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.security.CurrentUser;

/**
 * The tutor entrance assessment: upload the lecture notes for a course unit, take
 * a timed quiz written from them, get marked. It checks that a tutor can teach the
 * unit the way the lecturer does. Tutors are students themselves, so grades and
 * year of study are never asked for. Passing does not verify a tutor; an admin
 * does that (see {@code AdminService.setTutorVerified}).
 *
 * <p>AI calls take many seconds, so they always run outside a database
 * transaction: one short transaction claims the work, another stores it.
 */
@Service
public class AssessmentService {

    public static final int PASS_MARK = 70;
    public static final int MINUTES = 20;
    static final Duration RETRY_AFTER = Duration.ofHours(24);
    static final int MAX_QUIZZES_PER_DAY = 5;

    /** Multiple choice is worth 49 and writing 51, so guessing alone can never pass. */
    private static final int MCQ_POINTS = 7;
    private static final int WRITTEN_TOTAL = 51;

    /** Allows for a slow connection when the browser submits at zero. */
    private static final Duration GRACE = Duration.ofSeconds(15);
    /** After this long, an AI call is assumed dead and may be started again. */
    private static final Duration AI_STALE_AFTER = Duration.ofMinutes(6);
    private static final int MAX_FILES = 5;
    private static final int MAX_FILE_BYTES = 5 * 1024 * 1024;
    private static final int MAX_TOTAL_BYTES = 15 * 1024 * 1024;
    private static final int MAX_ANSWER_CHARS = 2_000;
    private static final String UNAVAILABLE = "The assessment service is busy right now. Please try again in a few minutes.";

    private final AssessmentRepository assessments;
    private final AssessmentDocumentRepository documents;
    private final TutorProfileRepository profiles;
    private final CurrentUser currentUser;
    private final AssessmentAi ai;
    private final ObjectMapper json;
    private final TransactionTemplate tx;

    public AssessmentService(AssessmentRepository assessments, AssessmentDocumentRepository documents,
            TutorProfileRepository profiles, CurrentUser currentUser, AssessmentAi ai, ObjectMapper json,
            TransactionTemplate tx) {
        this.assessments = assessments;
        this.documents = documents;
        this.profiles = profiles;
        this.currentUser = currentUser;
        this.ai = ai;
        this.json = json;
        this.tx = tx;
    }

    // ── tutor ────────────────────────────────────────────────────────────────

    public AssessmentOverviewResponse overview() {
        return overview(requireTutor());
    }

    public AssessmentOverviewResponse prepare(String rawUnit, List<MultipartFile> files) {
        String tutorId = requireTutor();
        String unit = rawUnit.trim().replaceAll("\\s+", " ");
        if (unit.length() < 3 || unit.length() > 120) {
            throw ApiException.badRequest("Enter the course unit name.", "unit", "Use between 3 and 120 characters.");
        }
        List<AssessmentAi.NotesFile> notes = readNotes(files);

        String id = tx.execute(status -> {
            // Locking the profile row stops two tabs from preparing two quizzes at once.
            TutorProfile profile = lockProfile(tutorId);
            requireCanStart(tutorId, profile, unit);
            Assessment assessment = new Assessment();
            assessment.setTutorId(tutorId);
            assessment.setUnit(unit);
            assessment.setSimulated(ai.simulated());
            String assessmentId = assessments.save(assessment).getId();
            for (int i = 0; i < notes.size(); i++) {
                documents.save(new AssessmentDocument(assessmentId, fileName(files.get(i)),
                        notes.get(i).contentType(), notes.get(i).content()));
            }
            return assessmentId;
        });

        try {
            String quizJson = write(ai.writeQuiz(unit, notes));
            tx.executeWithoutResult(status -> {
                Assessment assessment = lockOwned(id, tutorId);
                if (assessment.getStatus() != AssessmentStatus.PREPARING) return;
                assessment.setQuizJson(quizJson);
                assessment.setStatus(AssessmentStatus.READY);
            });
        } catch (AssessmentAi.UnusableNotesException ex) {
            // Keeps the row: it still used an AI call, so it counts to the daily limit.
            tx.executeWithoutResult(status -> discard(lockOwned(id, tutorId)));
            throw ApiException.badRequest(ex.getMessage(), "notes", ex.getMessage());
        } catch (RuntimeException ex) {
            // Our fault, not the tutor's: leave no trace, so it does not count against them.
            tx.executeWithoutResult(status -> {
                documents.deleteAll(documents.findByAssessmentId(id));
                documents.flush();
                assessments.deleteById(id);
            });
            if (ex instanceof AssessmentAi.UnavailableException) throw new ApiException(503, UNAVAILABLE);
            throw ex;
        }
        return overview(tutorId);
    }

    public AssessmentOverviewResponse start(String id) {
        String tutorId = requireTutor();
        tx.executeWithoutResult(status -> {
            Assessment assessment = lockOwned(id, tutorId);
            if (assessment.getStatus() == AssessmentStatus.IN_PROGRESS) return; // double click or refresh
            if (assessment.getStatus() != AssessmentStatus.READY) {
                throw ApiException.conflict("This quiz can no longer be started.");
            }
            Instant now = Instant.now();
            assessment.setStatus(AssessmentStatus.IN_PROGRESS);
            assessment.setStartedAt(now);
            assessment.setExpiresAt(now.plus(Duration.ofMinutes(MINUTES)));
        });
        return overview(tutorId);
    }

    /** Only before the questions have been seen; otherwise it would be a free retry. */
    public AssessmentOverviewResponse discard(String id) {
        String tutorId = requireTutor();
        tx.executeWithoutResult(status -> {
            Assessment assessment = lockOwned(id, tutorId);
            if (assessment.getStatus() != AssessmentStatus.READY) {
                throw ApiException.conflict("A quiz can only be discarded before it starts.");
            }
            discard(assessment);
        });
        return overview(tutorId);
    }

    /** Autosave, so a refresh or a lost connection does not lose work. */
    public void saveAnswers(String id, AssessmentAnswersRequest request) {
        String tutorId = requireTutor();
        tx.executeWithoutResult(status -> {
            Assessment assessment = lockOwned(id, tutorId);
            if (assessment.getStatus() != AssessmentStatus.IN_PROGRESS || pastDeadline(assessment)) {
                throw ApiException.conflict("Time is up: these answers were not saved.");
            }
            store(assessment, request);
        });
    }

    /** Locks the answers in and marks them. Safe to call again if marking failed. */
    public AssessmentOverviewResponse submit(String id, AssessmentAnswersRequest request) {
        String tutorId = requireTutor();
        Assessment claimed = tx.execute(status -> {
            Assessment assessment = lockOwned(id, tutorId);
            Instant now = Instant.now();
            switch (assessment.getStatus()) {
                case PASSED, FAILED -> {
                    return null;
                }
                case IN_PROGRESS -> {
                    // Late answers are ignored; the last autosave is what gets marked.
                    if (!pastDeadline(assessment)) store(assessment, request);
                    assessment.setFinishedAt(now.isBefore(assessment.getExpiresAt()) ? now : assessment.getExpiresAt());
                    assessment.setStatus(AssessmentStatus.SUBMITTED);
                }
                case SUBMITTED -> {
                    if (assessment.getMarkingStartedAt() != null
                            && assessment.getMarkingStartedAt().plus(AI_STALE_AFTER).isAfter(now)) {
                        throw ApiException.conflict("Your answers are already being marked. Check back in a minute.");
                    }
                }
                default -> throw ApiException.conflict("This quiz has not been started.");
            }
            assessment.setMarkingStartedAt(now);
            return assessment;
        });
        if (claimed == null) return overview(tutorId);

        Quiz quiz = quiz(claimed);
        Map<String, String> answers = answers(claimed);
        Marks marks;
        try {
            marks = markWritten(claimed.getUnit(), quiz, answers);
        } catch (RuntimeException ex) {
            tx.executeWithoutResult(status -> lockOwned(id, tutorId).setMarkingStartedAt(null));
            if (ex instanceof AssessmentAi.UnavailableException) {
                throw new ApiException(503,
                        "Your answers are saved, but marking is not available right now. Try again in a few minutes.");
            }
            throw ex;
        }
        int score = score(quiz, answers, marks);
        String marksJson = write(marks);
        tx.executeWithoutResult(status -> {
            TutorProfile profile = lockProfile(tutorId);
            Assessment assessment = lockOwned(id, tutorId);
            if (assessment.getStatus() != AssessmentStatus.SUBMITTED) return;
            assessment.setScore(score);
            assessment.setMarksJson(marksJson);
            assessment.setMarkingStartedAt(null);
            assessment.setStatus(score >= PASS_MARK ? AssessmentStatus.PASSED : AssessmentStatus.FAILED);
            if (score >= PASS_MARK) recordPass(profile, assessment);
        });
        return overview(tutorId);
    }

    // ── admin (callers check the role) ───────────────────────────────────────

    public record Download(String fileName, String contentType, byte[] content) {
    }

    public List<AdminAssessmentResponse> forAdmin(String tutorId) {
        return tx.execute(status -> {
            List<Assessment> attempts = assessments.findByTutorIdOrderByCreatedAtDesc(tutorId).stream()
                    .filter(a -> a.getStartedAt() != null).toList();
            Map<String, List<AssessmentDocument>> files = documents
                    .findByAssessmentIdIn(attempts.stream().map(Assessment::getId).toList()).stream()
                    .collect(Collectors.groupingBy(AssessmentDocument::getAssessmentId));
            return attempts.stream().map(a -> toAdmin(a, files.getOrDefault(a.getId(), List.of()))).toList();
        });
    }

    public Download download(String documentId) {
        return tx.execute(status -> documents.findById(documentId)
                .map(d -> new Download(d.getFileName(), d.getContentType(), d.content()))
                .orElseThrow(() -> ApiException.notFound("We could not find that file.")));
    }

    // ── rules ────────────────────────────────────────────────────────────────

    static int score(Quiz quiz, Map<String, String> answers, Marks marks) {
        long correct = quiz.mcqs().stream()
                .filter(q -> String.valueOf(q.correct()).equals(answers.get(q.id()))).count();
        int written = marks.written().stream().mapToInt(Marks.WrittenMark::marks).sum();
        return (int) (correct * MCQ_POINTS
                + Math.round(written * (double) WRITTEN_TOTAL / (Quiz.WRITTEN_COUNT * Marks.OUT_OF)));
    }

    private void requireCanStart(String tutorId, TutorProfile profile, String unit) {
        List<Assessment> attempts = assessments.findByTutorIdOrderByCreatedAtDesc(tutorId);
        for (Assessment a : attempts) {
            if (a.getStatus() == AssessmentStatus.PREPARING && a.getCreatedAt().plus(AI_STALE_AFTER).isBefore(Instant.now())) {
                discard(a); // the server stopped while writing this quiz
            }
        }
        if (attempts.stream().anyMatch(AssessmentService::open)) {
            throw ApiException.conflict("Finish the quiz you already have first.");
        }
        if (profile.getAssessedUnits().stream().anyMatch(u -> u.approved() && u.unit().equalsIgnoreCase(unit))) {
            throw ApiException.conflict("You have already passed the assessment for " + unit
                    + ". If students cannot see it, add it to the course units on your profile.");
        }
        if (nextAttemptAt(attempts, unit) != null) {
            throw ApiException.conflict("You can try " + unit + " again 24 hours after your last attempt.");
        }
        if (assessments.countByTutorIdAndCreatedAtAfter(tutorId, Instant.now().minus(Duration.ofDays(1)))
                >= MAX_QUIZZES_PER_DAY) {
            throw ApiException.conflict("You have prepared " + MAX_QUIZZES_PER_DAY
                    + " quizzes in the last 24 hours. Please try again tomorrow.");
        }
    }

    /** 24 hours after the latest failed attempt at this unit; null when that is past. */
    private static Instant nextAttemptAt(List<Assessment> attempts, String unit) {
        return attempts.stream()
                .filter(a -> a.getUnit().equalsIgnoreCase(unit))
                .filter(a -> a.getStatus() == AssessmentStatus.FAILED && a.getFinishedAt() != null)
                .map(a -> a.getFinishedAt().plus(RETRY_AFTER))
                .filter(at -> at.isAfter(Instant.now()))
                .max(Instant::compareTo).orElse(null);
    }

    private static boolean open(Assessment a) {
        return switch (a.getStatus()) {
            case PREPARING, READY, IN_PROGRESS, SUBMITTED -> true;
            case PASSED, FAILED, DISCARDED -> false;
        };
    }

    private static boolean pastDeadline(Assessment a) {
        return Instant.now().isAfter(a.getExpiresAt().plus(GRACE));
    }

    private Marks markWritten(String unit, Quiz quiz, Map<String, String> answers) {
        List<AssessmentAi.WrittenAnswer> attempted = quiz.written().stream()
                .map(q -> new AssessmentAi.WrittenAnswer(q, answers.getOrDefault(q.id(), "").trim()))
                .filter(a -> !a.answer().isEmpty()).toList();
        Marks marked = attempted.isEmpty() ? new Marks(List.of(), "You did not answer the written questions.")
                : ai.mark(unit, attempted);
        // Blank answers score 0 without asking the AI.
        List<Marks.WrittenMark> all = quiz.written().stream().map(q -> marked.written().stream()
                .filter(m -> m.questionId().equals(q.id())).findFirst()
                .orElse(new Marks.WrittenMark(q.id(), 0, "No answer given."))).toList();
        return new Marks(all, marked.summary());
    }

    private static void recordPass(TutorProfile profile, Assessment a) {
        // A retake never removes an approval an admin already gave.
        boolean approved = profile.getAssessedUnits().stream()
                .anyMatch(u -> u.approved() && u.unit().equalsIgnoreCase(a.getUnit()));
        if (approved) return;
        profile.getAssessedUnits().removeIf(u -> u.unit().equalsIgnoreCase(a.getUnit()));
        profile.getAssessedUnits().add(new AssessedUnit(a.getUnit(), a.getScore(), a.getFinishedAt(), false));
        if (profile.getSubjects().stream().noneMatch(s -> s.equalsIgnoreCase(a.getUnit()))) {
            profile.getSubjects().add(a.getUnit());
        }
    }

    private void store(Assessment assessment, AssessmentAnswersRequest request) {
        Quiz quiz = quiz(assessment);
        Map<String, String> kept = new LinkedHashMap<>();
        quiz.mcqs().forEach(q -> {
            String answer = request.answers().get(q.id());
            if (answer != null && answer.matches("[0-3]")) kept.put(q.id(), answer);
        });
        quiz.written().forEach(q -> {
            String answer = request.answers().get(q.id());
            if (answer != null && !answer.isBlank()) {
                kept.put(q.id(), answer.length() > MAX_ANSWER_CHARS ? answer.substring(0, MAX_ANSWER_CHARS) : answer);
            }
        });
        assessment.setAnswersJson(write(kept));
        // Only ever goes up, so a reloaded page cannot reset the counters.
        assessment.setTabSwitches(Math.max(assessment.getTabSwitches(), request.tabSwitches()));
        assessment.setPastes(Math.max(assessment.getPastes(), request.pastes()));
    }

    private void discard(Assessment assessment) {
        assessment.setStatus(AssessmentStatus.DISCARDED);
        assessment.setQuizJson(null);
        documents.deleteAll(documents.findByAssessmentId(assessment.getId()));
    }

    // ── files ────────────────────────────────────────────────────────────────

    private static List<AssessmentAi.NotesFile> readNotes(List<MultipartFile> files) {
        if (files.isEmpty()) throw badNotes("Upload your lecture notes for this unit.");
        if (files.size() > MAX_FILES) throw badNotes("Upload at most " + MAX_FILES + " files.");
        if (files.stream().mapToLong(MultipartFile::getSize).sum() > MAX_TOTAL_BYTES) {
            throw badNotes("Your files can be up to 15 MB in total.");
        }
        return files.stream().map(AssessmentService::readNotes).toList();
    }

    private static AssessmentAi.NotesFile readNotes(MultipartFile file) {
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException ex) {
            throw badNotes("We could not read that file. Please try again.");
        }
        if (content.length == 0) throw badNotes("One of these files is empty.");
        if (content.length > MAX_FILE_BYTES) throw badNotes("Each file can be up to 5 MB.");
        String type = detectType(content);
        if (type == null) throw badNotes("Upload PDF, JPG, PNG or plain text files.");
        return new AssessmentAi.NotesFile(type, content);
    }

    private static ApiException badNotes(String message) {
        return ApiException.badRequest(message, "notes", message);
    }

    /** Looks at the bytes: the name and type the browser sends cannot be trusted. */
    static String detectType(byte[] b) {
        if (b.length > 4 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F') return "application/pdf";
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        for (byte value : b) {
            if (value == 0) return null;
        }
        try {
            StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b));
            return "text/plain";
        } catch (CharacterCodingException ex) {
            return null;
        }
    }

    private static String fileName(MultipartFile file) {
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1)
                .replaceAll("[\\p{Cntrl}\"]", "").trim();
        if (name.isEmpty()) return "notes";
        return name.length() <= 200 ? name : name.substring(name.length() - 200);
    }

    // ── mapping ──────────────────────────────────────────────────────────────

    private AssessmentOverviewResponse overview(String tutorId) {
        return tx.execute(status -> {
            TutorProfile profile = profiles.findById(tutorId).orElseThrow();
            List<Assessment> attempts = assessments.findByTutorIdOrderByCreatedAtDesc(tutorId);
            return new AssessmentOverviewResponse(
                    profile.isVerified(), PASS_MARK, MINUTES, ai.simulated(),
                    attempts.stream().filter(AssessmentService::open)
                            .filter(a -> a.getStatus() != AssessmentStatus.PREPARING
                                    || a.getCreatedAt().plus(AI_STALE_AFTER).isAfter(Instant.now()))
                            .findFirst().map(this::toTutor).orElse(null),
                    attempts.stream().filter(a -> a.getScore() != null).map(this::toTutor).toList(),
                    unitStatuses(profile, attempts));
        });
    }

    private static List<UnitStatusResponse> unitStatuses(TutorProfile profile, List<Assessment> attempts) {
        Map<String, UnitStatusResponse> units = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        profile.getAssessedUnits().forEach(u -> {
            boolean listed = profile.getSubjects().stream().anyMatch(s -> s.equalsIgnoreCase(u.unit()));
            if (!listed) return; // the tutor chose to stop teaching it
            units.put(u.unit(), new UnitStatusResponse(u.unit(),
                    profile.isVerified() && u.approved() ? Status.VERIFIED : Status.WAITING, u.score(), null));
        });
        Stream.concat(profile.getSubjects().stream(), attempts.stream()
                        .filter(a -> nextAttemptAt(attempts, a.getUnit()) != null).map(Assessment::getUnit))
                .filter(unit -> !units.containsKey(unit))
                .forEach(unit -> {
                    Instant next = nextAttemptAt(attempts, unit);
                    // A pass is only ever removed by an admin.
                    boolean rejected = attempts.stream()
                            .filter(a -> a.getUnit().equalsIgnoreCase(unit) && a.getScore() != null)
                            .findFirst().filter(a -> a.getStatus() == AssessmentStatus.PASSED).isPresent();
                    units.put(unit, new UnitStatusResponse(unit, rejected ? Status.REJECTED : Status.NOT_PASSED,
                            null, next == null ? null : next.toString()));
                });
        return List.copyOf(units.values());
    }

    private AssessmentResponse toTutor(Assessment a) {
        boolean running = a.getStatus() == AssessmentStatus.IN_PROGRESS;
        boolean marked = a.getScore() != null && a.getQuizJson() != null && a.getMarksJson() != null;
        Quiz quiz = running || marked ? quiz(a) : null;
        Marks marks = marked ? read(a.getMarksJson(), Marks.class) : null;
        Map<String, String> answers = running || marked ? answers(a) : Map.of();

        List<AssessmentResponse.Question> questions = new ArrayList<>();
        if (running) {
            quiz.mcqs().forEach(q -> questions.add(new AssessmentResponse.Question(q.id(), q.prompt(), q.options())));
            quiz.written().forEach(q -> questions.add(new AssessmentResponse.Question(q.id(), q.prompt(), List.of())));
        }
        return new AssessmentResponse(a.getId(), a.getUnit(), a.getStatus().name(), a.getCreatedAt().toString(),
                a.getFinishedAt() == null ? null : a.getFinishedAt().toString(),
                running ? Math.max(0, Duration.between(Instant.now(), a.getExpiresAt()).toSeconds()) : null,
                a.getScore(), a.isSimulated(), questions, running ? answers : Map.of(),
                marks == null ? null : marks.summary(),
                // Topics only: showing the right options would leak them to the next applicant.
                marks == null ? List.of() : quiz.mcqs().stream()
                        .filter(q -> !String.valueOf(q.correct()).equals(answers.get(q.id())))
                        .map(Quiz.Mcq::topic).distinct().toList(),
                marks == null ? List.of() : quiz.written().stream().map(q -> {
                    Marks.WrittenMark m = markFor(marks, q.id());
                    return new AssessmentResponse.WrittenFeedback(q.prompt(), m.marks(), Marks.OUT_OF, m.feedback());
                }).toList());
    }

    private AdminAssessmentResponse toAdmin(Assessment a, List<AssessmentDocument> files) {
        Quiz quiz = a.getQuizJson() == null ? null : quiz(a);
        Marks marks = a.getMarksJson() == null ? null : read(a.getMarksJson(), Marks.class);
        Map<String, String> answers = answers(a);
        return new AdminAssessmentResponse(a.getId(), a.getUnit(), a.getStatus().name(), a.getCreatedAt().toString(),
                a.getFinishedAt() == null ? null : a.getFinishedAt().toString(), a.getScore(),
                a.getFinishedAt() == null ? null
                        : (int) Math.ceil(Duration.between(a.getStartedAt(), a.getFinishedAt()).toSeconds() / 60.0),
                a.getTabSwitches(), a.getPastes(), a.isSimulated(), marks == null ? null : marks.summary(),
                files.stream().map(d -> new AdminAssessmentResponse.Document(
                        d.getId(), d.getFileName(), d.getSizeBytes())).toList(),
                quiz == null ? List.of() : quiz.mcqs().stream().map(q -> new AdminAssessmentResponse.ChoiceAnswer(
                        q.prompt(), q.source(), q.options(), q.correct(),
                        answers.containsKey(q.id()) ? Integer.valueOf(answers.get(q.id())) : null)).toList(),
                quiz == null ? List.of() : quiz.written().stream().map(q -> {
                    Marks.WrittenMark m = marks == null ? null : markFor(marks, q.id());
                    return new AdminAssessmentResponse.WrittenAnswer(q.prompt(), q.source(), answers.getOrDefault(q.id(), ""),
                            m == null ? null : m.marks(), Marks.OUT_OF, m == null ? null : m.feedback());
                }).toList());
    }

    private static Marks.WrittenMark markFor(Marks marks, String questionId) {
        return marks.written().stream().filter(m -> m.questionId().equals(questionId)).findFirst().orElseThrow();
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private String requireTutor() {
        User user = currentUser.requireUser();
        if (user.getRole() != UserRole.TUTOR) throw ApiException.forbidden("Only tutors take the assessment.");
        return user.getId();
    }

    private TutorProfile lockProfile(String tutorId) {
        return profiles.lockById(tutorId).orElseThrow(() -> ApiException.notFound("We could not find your tutor profile."));
    }

    private Assessment lockOwned(String id, String tutorId) {
        return assessments.lockOwned(id, tutorId)
                .orElseThrow(() -> ApiException.notFound("We could not find that quiz."));
    }

    private Quiz quiz(Assessment a) {
        return read(a.getQuizJson(), Quiz.class);
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> answers(Assessment a) {
        return a.getAnswersJson() == null ? Map.of() : read(a.getAnswersJson(), Map.class);
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private <T> T read(String value, Class<T> type) {
        try {
            return json.readValue(value, type);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Stored assessment data is unreadable", ex);
        }
    }
}
