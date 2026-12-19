package ug.tutorug.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import ug.tutorug.api.domain.Assessment;
import ug.tutorug.api.domain.AvailabilitySlot;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.repository.AssessmentRepository;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.service.assessment.AssessmentAi;
import ug.tutorug.api.service.assessment.Quiz;

/** The tutor entrance assessment end to end, using the stand-in marker. */
@SpringBootTest
@ActiveProfiles("dev")
@AutoConfigureMockMvc
@Import(TestDataSeeder.class)
class AssessmentIntegrationTest {

    private static final String LONG_ANSWER = "word ".repeat(45);

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;
    @Autowired private TutorProfileRepository profiles;
    @Autowired private AssessmentRepository assessments;
    @Autowired private PasswordEncoder passwords;
    @Autowired private TransactionTemplate tx;
    @MockitoSpyBean private AssessmentAi ai;

    @AfterEach
    void resetAi() {
        reset(ai);
    }

    private record Tutor(String id, String token) {
    }

    private record Reply(int status, JsonNode body) {
        String message() {
            return body.get("message").asText();
        }
    }

    @Test
    void passingThenAdminApprovalMakesTheTutorPublic() throws Exception {
        Tutor tutor = tutor();
        String admin = admin();
        assertThat(send(get("/api/tutors/" + tutor.id()), null).status()).isEqualTo(404);
        assertThat(send(get("/api/tutors/" + tutor.id()), tutor.token()).status()).isEqualTo(200);
        assertThat(send(verify(tutor), admin).message()).contains("a passed course unit assessment");

        // A file above 1 MB has to be stored in several pieces.
        byte[] slides = new byte[2_300_000];
        new java.util.Random(1).nextBytes(slides);
        System.arraycopy("%PDF-1".getBytes(), 0, slides, 0, 6);
        Reply prepared = prepare(tutor, "Organic Chemistry", slides, "Lecture 2: alkenes".getBytes());
        assertThat(prepared.status()).as(prepared.body().toString()).isEqualTo(200);
        JsonNode current = prepared.body().get("current");
        assertThat(current.get("status").asText()).isEqualTo("READY");
        assertThat(current.get("questions")).isEmpty();

        String id = current.get("id").asText();
        Reply started = send(post("/api/assessments/" + id + "/start"), tutor.token());
        assertThat(started.body().get("current").get("questions")).hasSize(10);
        assertThat(started.body().toString()).doesNotContain("\"correct").doesNotContain("markingGuide");
        assertThat(started.body().get("current").get("secondsLeft").asLong()).isBetween(1_190L, 1_200L);

        Reply done = submit(tutor, id, perfect(id), 2, 1);
        assertThat(done.status()).as(done.body().toString()).isEqualTo(200);
        assertThat(done.body().get("current").isNull()).isTrue();
        // 49 for multiple choice plus 24/30 of 51.
        assertThat(done.body().get("history").get(0).get("score").asInt()).isEqualTo(90);
        assertThat(done.body().get("history").get(0).get("status").asText()).isEqualTo("PASSED");

        // Passing is not enough: still hidden until an admin approves.
        assertThat(send(get("/api/tutors/" + tutor.id()), null).status()).isEqualTo(404);

        JsonNode review = send(get("/api/admin/users/" + tutor.id() + "/assessments"), admin).body().get(0);
        assertThat(review.get("tabSwitches").asInt()).isEqualTo(2);
        assertThat(review.get("pastes").asInt()).isEqualTo(1);
        assertThat(review.get("notes")).extracting(n -> n.get("fileName").asText())
                .containsExactlyInAnyOrder("week 1.pdf", "week 2.pdf");
        for (JsonNode file : review.get("notes")) {
            if (file.get("sizeBytes").asInt() != slides.length) continue;
            String url = "/api/admin/assessment-documents/" + file.get("id").asText();
            var response = mvc.perform(get(url).header("Authorization", "Bearer " + admin)).andReturn().getResponse();
            assertThat(response.getContentAsByteArray()).isEqualTo(slides);
            assertThat(response.getHeader("Content-Disposition")).startsWith("attachment");
            assertThat(send(get(url), tutor.token()).status()).isEqualTo(403);
        }
        assertThat(review.get("written").get(0).get("marks").asInt()).isEqualTo(8);

        assertThat(send(verify(tutor), admin).status()).isEqualTo(200);
        JsonNode publicView = send(get("/api/tutors/" + tutor.id()), null).body();
        assertThat(publicView.get("assessedUnits").get(0).get("unit").asText()).isEqualTo("Organic Chemistry");
        assertThat(publicView.get("assessedUnits").get(0).get("score").asInt()).isEqualTo(90);
        assertThat(publicView.get("rating").isNull()).isTrue();

        assertThat(prepare(tutor, "organic chemistry").status()).isEqualTo(409);
    }

    @Test
    void failingBlocksARetryFor24Hours() throws Exception {
        Tutor tutor = tutor();
        String id = started(tutor);
        Reply failed = submit(tutor, id, Map.of(), 0, 0);
        assertThat(failed.body().get("history").get(0).get("status").asText()).isEqualTo("FAILED");
        assertThat(failed.body().get("history").get(0).get("score").asInt()).isZero();
        assertThat(unit(failed, "Physics").get("status").asText()).isEqualTo("NOT_PASSED");
        assertThat(unit(failed, "Physics").get("nextAttemptAt").isNull()).isFalse();

        // Only the failed unit has to wait.
        String other = prepare(tutor, "Statistics").body().get("current").get("id").asText();
        assertThat(send(post("/api/assessments/" + other + "/discard"), tutor.token()).status()).isEqualTo(200);

        Reply blocked = prepare(tutor, "Physics");
        assertThat(blocked.status()).isEqualTo(409);
        assertThat(blocked.message()).contains("24 hours");

        change(id, a -> {
            a.setCreatedAt(Instant.now().minus(Duration.ofHours(25)));
            a.setFinishedAt(Instant.now().minus(Duration.ofHours(24)).minusSeconds(5));
        });
        assertThat(prepare(tutor, "Physics").status()).isEqualTo(200);
    }

    @Test
    void everyUnitIsVerifiedOnItsOwn() throws Exception {
        Tutor tutor = tutor(); // lists Physics, which is never tested here
        String admin = admin();
        pass(tutor, "Algebra");
        pass(tutor, "Calculus");
        assertThat(send(decide(tutor, "Algebra", true), admin).status()).isEqualTo(400); // verify first
        assertThat(send(verify(tutor), admin).status()).isEqualTo(200);
        assertThat(subjects(tutor)).containsExactlyInAnyOrder("Algebra", "Calculus");

        // A unit passed later stays hidden and cannot be booked until it is approved.
        Reply done = pass(tutor, "Statistics");
        assertThat(unit(done, "Statistics").get("status").asText()).isEqualTo("WAITING");
        assertThat(unit(done, "Algebra").get("status").asText()).isEqualTo("VERIFIED");
        assertThat(unit(done, "Physics").get("status").asText()).isEqualTo("NOT_PASSED");
        assertThat(subjects(tutor)).doesNotContain("Statistics", "Physics");
        String student = token(user(UserRole.STUDENT));
        for (String hidden : List.of("Statistics", "Physics")) {
            Reply booking = send(post("/api/sessions").contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("tutorId", tutor.id(), "subject", hidden,
                            "scheduledAt", "2099-01-05T09:00:00"))), student);
            assertThat(booking.status()).isEqualTo(400);
            assertThat(booking.message()).contains("not verified to teach");
        }
        assertThat(send(decide(tutor, "Statistics", true), tutor.token()).status()).isEqualTo(403);
        assertThat(send(decide(tutor, "statistics", true), admin).status()).isEqualTo(200);
        assertThat(subjects(tutor)).contains("Statistics");

        // Rejecting one unit leaves the others alone, and the tutor can be tested again.
        assertThat(send(decide(tutor, "Calculus", false), admin).status()).isEqualTo(200);
        assertThat(subjects(tutor)).containsExactlyInAnyOrder("Algebra", "Statistics");
        assertThat(unit(send(get("/api/assessments"), tutor.token()), "Calculus").get("status").asText())
                .isEqualTo("REJECTED");
        assertThat(prepare(tutor, "Calculus").status()).isEqualTo(200);

        // The tutor still sees everything they listed; students do not.
        assertThat(send(get("/api/tutors/" + tutor.id()), tutor.token()).body().get("listedSubjects")).hasSize(4);
        assertThat(send(get("/api/tutors/" + tutor.id()), null).body().get("listedSubjects").isNull()).isTrue();
    }

    @Test
    void lateAnswersAreIgnoredAndTheAutosaveIsMarked() throws Exception {
        Tutor tutor = tutor();
        String id = started(tutor);
        Map<String, String> choicesOnly = new HashMap<>(perfect(id));
        choicesOnly.keySet().removeIf(k -> k.startsWith("w"));
        assertThat(send(put("/api/assessments/" + id + "/answers").contentType(MediaType.APPLICATION_JSON)
                .content(answers(choicesOnly, 0, 0)), tutor.token()).status()).isEqualTo(204);

        change(id, a -> a.setExpiresAt(Instant.now().minusSeconds(60)));
        assertThat(send(put("/api/assessments/" + id + "/answers").contentType(MediaType.APPLICATION_JSON)
                .content(answers(perfect(id), 0, 0)), tutor.token()).status()).isEqualTo(409);
        Reply done = submit(tutor, id, perfect(id), 0, 0);
        // Every multiple-choice answer right, nothing written: guessing alone cannot pass.
        assertThat(done.body().get("history").get(0).get("score").asInt()).isEqualTo(49);
    }

    @Test
    void anOutageKeepsTheAnswersAndDoesNotUseAnAttempt() throws Exception {
        Tutor tutor = tutor();
        doThrow(new AssessmentAi.UnavailableException("down", null)).when(ai).writeQuiz(any(), any());
        assertThat(prepare(tutor, "Physics").status()).isEqualTo(503);
        assertThat(assessments.findByTutorIdOrderByCreatedAtDesc(tutor.id())).isEmpty();
        reset(ai);

        String id = started(tutor);
        doThrow(new AssessmentAi.UnavailableException("down", null)).when(ai).mark(any(), any());
        assertThat(submit(tutor, id, perfect(id), 0, 0).status()).isEqualTo(503);
        reset(ai);
        assertThat(send(get("/api/assessments"), tutor.token()).body().get("current").get("status").asText())
                .isEqualTo("SUBMITTED");
        // The retry marks the saved answers, not whatever is sent now.
        assertThat(submit(tutor, id, Map.of(), 0, 0).body().get("history").get(0).get("score").asInt()).isEqualTo(90);
    }

    @Test
    void anUnusableNotesIsExplainedToTheTutor() throws Exception {
        Tutor tutor = tutor();
        doThrow(new AssessmentAi.UnusableNotesException("Upload fuller notes.")).when(ai).writeQuiz(any(), any());
        Reply rejected = prepare(tutor, "asdf");
        assertThat(rejected.status()).isEqualTo(400);
        assertThat(rejected.message()).isEqualTo("Upload fuller notes.");
        assertThat(send(get("/api/assessments"), tutor.token()).body().get("current").isNull()).isTrue();
    }

    @Test
    void discardingIsLimitedAndOnlyPossibleBeforeStarting() throws Exception {
        Tutor tutor = tutor();
        for (int i = 0; i < 5; i++) {
            String id = prepare(tutor, "Physics").body().get("current").get("id").asText();
            assertThat(prepare(tutor, "Physics").status()).isEqualTo(409);
            assertThat(send(post("/api/assessments/" + id + "/discard"), tutor.token()).status()).isEqualTo(200);
        }
        assertThat(prepare(tutor, "Physics").message()).contains("5 quizzes");

        Tutor other = tutor();
        String running = started(other);
        assertThat(send(post("/api/assessments/" + running + "/discard"), other.token()).status()).isEqualTo(409);
        assertThat(send(post("/api/assessments/" + running + "/start"), tutor.token()).status()).isEqualTo(404);
    }

    @Test
    void refusesBadUploadsAndNonTutors() throws Exception {
        Tutor tutor = tutor();
        assertThat(prepare(tutor, "  ").status()).isEqualTo(400);
        assertThat(prepare(tutor, "x".repeat(121)).status()).isEqualTo(400);
        assertThat(prepare(tutor, "Physics", new byte[] {'P', 'K', 3, 4, 0, 0}).message()).contains("PDF, JPG, PNG");
        byte[] page = "notes".getBytes();
        assertThat(prepare(tutor, "Physics", page, page, page, page, page, page).message()).contains("at most 5");
        byte[] large = new byte[4_000_000];
        java.util.Arrays.fill(large, (byte) 'a');
        assertThat(prepare(tutor, "Physics", large, large, large, large).message()).contains("15 MB");
        assertThat(send(multipart("/api/assessments").param("unit", "Physics"), tutor.token()).status()).isEqualTo(400);
        assertThat(send(get("/api/assessments"), admin()).status()).isEqualTo(403);
        assertThat(send(get("/api/assessments"), null).status()).isEqualTo(401);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private static MockHttpServletRequestBuilder verify(Tutor tutor) {
        return post("/api/admin/users/" + tutor.id() + "/verify").contentType(MediaType.APPLICATION_JSON)
                .content("{\"verified\":true}");
    }

    private static MockHttpServletRequestBuilder decide(Tutor tutor, String unit, boolean approved) {
        return post("/api/admin/users/" + tutor.id() + "/units").contentType(MediaType.APPLICATION_JSON)
                .content("{\"unit\":\"" + unit + "\",\"approved\":" + approved + "}");
    }

    private Reply pass(Tutor tutor, String unit) throws Exception {
        String id = prepare(tutor, unit).body().get("current").get("id").asText();
        send(post("/api/assessments/" + id + "/start"), tutor.token());
        return submit(tutor, id, perfect(id), 0, 0);
    }

    private static JsonNode unit(Reply overview, String name) {
        for (JsonNode unit : overview.body().get("units")) {
            if (unit.get("unit").asText().equals(name)) return unit;
        }
        throw new AssertionError(name + " is not in " + overview.body().get("units"));
    }

    private List<String> subjects(Tutor tutor) throws Exception {
        return json.convertValue(send(get("/api/tutors/" + tutor.id()), null).body().get("subjects"),
                new com.fasterxml.jackson.core.type.TypeReference<List<String>>() { });
    }

    private String started(Tutor tutor) throws Exception {
        String id = prepare(tutor, "Physics").body().get("current").get("id").asText();
        assertThat(send(post("/api/assessments/" + id + "/start"), tutor.token()).status()).isEqualTo(200);
        return id;
    }

    private Reply prepare(Tutor tutor, String unit, byte[]... files) throws Exception {
        var request = multipart("/api/assessments");
        byte[][] notes = files.length == 0 ? new byte[][] {"Lecture 1: forces".getBytes()} : files;
        for (int i = 0; i < notes.length; i++) {
            request.file(new MockMultipartFile("notes", "week " + (i + 1) + ".pdf", "application/pdf", notes[i]));
        }
        request.param("unit", unit);
        return send(request, tutor.token());
    }

    private Reply submit(Tutor tutor, String id, Map<String, String> answers, int switches, int pastes)
            throws Exception {
        return send(post("/api/assessments/" + id + "/submit").contentType(MediaType.APPLICATION_JSON)
                .content(answers(answers, switches, pastes)), tutor.token());
    }

    private String answers(Map<String, String> answers, int switches, int pastes) throws Exception {
        return json.writeValueAsString(Map.of("answers", answers, "tabSwitches", switches, "pastes", pastes));
    }

    private Map<String, String> perfect(String id) throws Exception {
        Quiz quiz = json.readValue(assessments.findById(id).orElseThrow().getQuizJson(), Quiz.class);
        Map<String, String> answers = new HashMap<>();
        quiz.mcqs().forEach(q -> answers.put(q.id(), String.valueOf(q.correct())));
        quiz.written().forEach(q -> answers.put(q.id(), LONG_ANSWER));
        return answers;
    }

    private void change(String id, java.util.function.Consumer<Assessment> edit) {
        tx.executeWithoutResult(s -> edit.accept(assessments.findById(id).orElseThrow()));
    }

    private Tutor tutor() throws Exception {
        String id = user(UserRole.TUTOR);
        return new Tutor(id, token(id));
    }

    private String admin() throws Exception {
        return token(user(UserRole.ADMIN));
    }

    private String user(UserRole role) {
        return tx.execute(s -> {
            User user = new User();
            user.setFullName("Assess " + role);
            user.setEmail("assess." + UUID.randomUUID() + "@example.com");
            user.setPasswordHash(passwords.encode("Demo1234"));
            user.setRole(role);
            user.setBio("Third-year student who enjoys explaining difficult ideas simply.");
            users.save(user);
            if (role == UserRole.TUTOR) {
                TutorProfile profile = new TutorProfile();
                profile.setUser(user);
                profile.setHourlyRate(20_000);
                profile.getSubjects().add("Physics");
                AvailabilitySlot slot = new AvailabilitySlot();
                slot.setTutorProfile(profile);
                slot.setDay("Monday");
                slot.setEnabled(true);
                slot.setStart("09:00");
                slot.setEnd("12:00");
                profile.getAvailability().addAll(List.of(slot));
                user.setTutorProfile(profile);
                profiles.save(profile);
            }
            return user.getId();
        });
    }

    private String token(String id) throws Exception {
        String email = users.findById(id).orElseThrow().getEmail();
        JsonNode body = send(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "password", "Demo1234"))), null).body();
        return body.has("token") ? body.get("token").asText() : body.get("accessToken").asText();
    }

    private Reply send(MockHttpServletRequestBuilder request, String token) throws Exception {
        if (token != null) request.header("Authorization", "Bearer " + token);
        var response = mvc.perform(request).andReturn().getResponse();
        String body = response.getContentAsString(StandardCharsets.UTF_8);
        return new Reply(response.getStatus(), body.startsWith("{") || body.startsWith("[")
                ? json.readTree(body) : json.createObjectNode());
    }
}
