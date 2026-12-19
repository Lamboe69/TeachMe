package ug.tutorug.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import ug.tutorug.api.domain.TutoringSession;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.domain.WalletTransaction;
import ug.tutorug.api.repository.SessionRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.repository.WalletRepository;
import ug.tutorug.api.repository.WalletTransactionRepository;
import ug.tutorug.api.service.SessionService;

/**
 * Regression tests for the security and money fixes: admin self-registration,
 * admin access control, the platform ledger, double-booking on accept,
 * disputes, idempotency-key reuse, login throttling and booking validation.
 *
 * <p>Shares the Spring context (and in-memory database) with
 * {@link ApiIntegrationTest}, so each test uses its own fresh student and a
 * tutor/time slot no other test touches.
 */
@SpringBootTest
@ActiveProfiles("dev")
@AutoConfigureMockMvc
@Import(TestDataSeeder.class)
class SecurityAndLedgerIntegrationTest {

    private static final ZoneId KAMPALA = ZoneId.of("Africa/Kampala");

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private SessionRepository sessionRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private WalletRepository walletRepository;
    @Autowired private WalletTransactionRepository transactionRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private SessionService sessionService;

    // ── security ─────────────────────────────────────────────────────────────

    @Test
    void publicRegistrationCannotCreateAnAdmin() throws Exception {
        MvcResult result = register("Eve Attacker", uniqueEmail("eve"), "ADMIN");
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(userRepository.findAll()).noneMatch(u -> u.getFullName().equals("Eve Attacker"));
    }

    @Test
    void onlyAdminsCanUseAdminEndpoints() throws Exception {
        String studentToken = freshStudent();
        assertThat(mockMvc.perform(get("/api/admin/stats").header("Authorization", bearer(studentToken)))
                .andReturn().getResponse().getStatus()).isEqualTo(403);
        assertThat(mockMvc.perform(get("/api/admin/stats"))
                .andReturn().getResponse().getStatus()).isEqualTo(401);

        String adminToken = adminToken();
        MvcResult stats = mockMvc.perform(get("/api/admin/stats").header("Authorization", bearer(adminToken)))
                .andReturn();
        assertThat(stats.getResponse().getStatus()).isEqualTo(200);

        // The platform ledger account never shows up as a user and cannot sign in.
        JsonNode users = json(mockMvc.perform(get("/api/admin/users")
                .header("Authorization", bearer(adminToken))).andReturn());
        users.forEach(u -> assertThat(u.get("id").asText()).isNotEqualTo("platform"));
        assertThat(mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"platform@tutorug.invalid\",\"password\":\"!disabled\"}"))
                .andReturn().getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void repeatedFailedLoginsAreThrottled() throws Exception {
        String email = uniqueEmail("locked");
        register("Locked Out", email, "STUDENT");
        String wrong = "{\"email\":\"" + email + "\",\"password\":\"WrongPass1\"}";
        for (int i = 0; i < 5; i++) {
            assertThat(mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                    .content(wrong)).andReturn().getResponse().getStatus()).isEqualTo(401);
        }
        // Even the right password is refused until the window passes.
        MvcResult blocked = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"Demo1234\"}")).andReturn();
        assertThat(blocked.getResponse().getStatus()).isEqualTo(429);
    }

    // ── money ────────────────────────────────────────────────────────────────

    @Test
    void completedSessionCreditsThePlatformFeeAndLedgersAddUp() throws Exception {
        String adminToken = adminToken();
        long platformBefore = platformBalance(adminToken);

        String studentToken = freshStudent();
        topUp(studentToken, 200_000, null);
        String tutorToken = login("isaac.demo@tutorug.ug");
        String tutorId = tutorIdFor("Isaac");
        long tutorBefore = availableBalance(tutorToken);

        String sessionId = book(studentToken, tutorId, nextWeekdayAt(DayOfWeek.THURSDAY, 14), 60);
        long fee = json(mockMvc.perform(get("/api/sessions/" + sessionId)
                .header("Authorization", bearer(studentToken))).andReturn()).get("fee").asLong();
        setStatus(tutorToken, sessionId, "ACCEPTED", 200);
        moveIntoPast(sessionId, 2);
        setStatus(tutorToken, sessionId, "COMPLETED", 200);
        setStatus(studentToken, sessionId, "COMPLETED", 200);

        long tutorNet = Math.round(fee * 0.9);
        assertThat(availableBalance(tutorToken) - tutorBefore).isEqualTo(tutorNet);
        // The fee no longer disappears: it lands in the platform ledger.
        assertThat(platformBalance(adminToken) - platformBefore).isEqualTo(fee - tutorNet);

        // Every wallet in this flow sums its ledger to its balance.
        String studentId = userIdOf(studentToken);
        assertLedgerMatchesBalance(studentId);
        assertLedgerMatchesBalance("platform");
    }

    @Test
    void reusingAReferenceForADifferentAmountIsRefused() throws Exception {
        String studentToken = freshStudent();
        String reference = "ref-" + UUID.randomUUID();
        assertThat(topUp(studentToken, 10_000, reference).getResponse().getStatus()).isEqualTo(200);
        assertThat(topUp(studentToken, 10_000, reference).getResponse().getStatus()).isEqualTo(200);
        assertThat(topUp(studentToken, 99_000, reference).getResponse().getStatus()).isEqualTo(409);
        assertThat(availableBalance(studentToken)).isEqualTo(10_000);
    }

    // ── sessions ─────────────────────────────────────────────────────────────

    @Test
    void tutorCannotAcceptTwoOverlappingRequests() throws Exception {
        String tutorToken = login("brian.demo@tutorug.ug");
        String tutorId = tutorIdFor("Brian");
        String first = freshStudent();
        String second = freshStudent();
        topUp(first, 200_000, null);
        topUp(second, 200_000, null);

        String wednesday11 = nextWeekdayAt(DayOfWeek.WEDNESDAY, 11);
        String wednesday12 = wednesday11.replace("T11:00", "T12:00");
        String sessionA = book(first, tutorId, wednesday11, 120); // 11:00–13:00
        String sessionB = book(second, tutorId, wednesday12, 60); // 12:00–13:00

        setStatus(tutorToken, sessionA, "ACCEPTED", 200);
        setStatus(tutorToken, sessionB, "ACCEPTED", 409);
    }

    @Test
    void bookingRejectsInvalidDurations() throws Exception {
        String studentToken = freshStudent();
        topUp(studentToken, 200_000, null);
        MvcResult result = mockMvc.perform(post("/api/sessions")
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson(tutorIdFor("Juliet"), nextWeekdayAt(DayOfWeek.MONDAY, 9), 1)))
                .andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(json(result).get("fieldErrors").has("durationMinutes")).isTrue();
    }

    @Test
    void disputedSessionIsHeldUntilAnAdminResolvesIt() throws Exception {
        String studentToken = freshStudent();
        topUp(studentToken, 200_000, null);
        long studentBefore = availableBalance(studentToken);
        String tutorToken = login("grace.demo@tutorug.ug");
        String sessionId = book(studentToken, tutorIdFor("Grace"), nextWeekdayAt(DayOfWeek.FRIDAY, 15), 60);
        setStatus(tutorToken, sessionId, "ACCEPTED", 200);

        // Too early: the session has not started.
        assertThat(dispute(studentToken, sessionId).getResponse().getStatus()).isEqualTo(400);

        moveIntoPast(sessionId, 1);
        setStatus(tutorToken, sessionId, "COMPLETED", 200); // tutor claims it happened
        MvcResult disputed = dispute(studentToken, sessionId);
        assertThat(disputed.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(disputed).get("status").asText()).isEqualTo("DISPUTED");

        // Automatic settlement must not pay the tutor while the dispute is open.
        moveIntoPast(sessionId, 72);
        sessionService.expireNoShowSessions();
        assertThat(sessionRepository.findById(sessionId).orElseThrow().getStatus().name())
                .isEqualTo("DISPUTED");

        MvcResult resolved = mockMvc.perform(post("/api/admin/sessions/" + sessionId + "/resolve-dispute")
                        .header("Authorization", bearer(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"outcome\":\"REFUND_STUDENT\",\"note\":\"Tutor did not attend.\"}"))
                .andReturn();
        assertThat(resolved.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(resolved).get("status").asText()).isEqualTo("CANCELLED");
        assertThat(availableBalance(studentToken)).isEqualTo(studentBefore);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private static String uniqueEmail(String prefix) {
        return prefix + "." + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
    }

    private MvcResult register(String name, String email, String role) throws Exception {
        return mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"" + name + "\",\"email\":\"" + email
                                + "\",\"password\":\"Demo1234\",\"role\":\"" + role + "\"}"))
                .andReturn();
    }

    private String freshStudent() throws Exception {
        MvcResult result = register("Test Student", uniqueEmail("student"), "STUDENT");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        return json(result).get("token").asText();
    }

    private String login(String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Demo1234\"}"))
                .andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        return json(result).get("token").asText();
    }

    private String adminToken() throws Exception {
        String email = "admin.test@example.com";
        if (!userRepository.existsByEmailIgnoreCase(email)) {
            User admin = new User();
            admin.setFullName("Test Admin");
            admin.setEmail(email);
            admin.setPasswordHash(passwordEncoder.encode("Demo1234"));
            admin.setRole(UserRole.ADMIN);
            userRepository.save(admin);
        }
        return login(email);
    }

    private String userIdOf(String token) throws Exception {
        return json(mockMvc.perform(get("/api/auth/me").header("Authorization", bearer(token))).andReturn())
                .get("id").asText();
    }

    private String tutorIdFor(String name) throws Exception {
        return json(mockMvc.perform(get("/api/tutors?search=" + name)).andReturn())
                .get("content").get(0).get("id").asText();
    }

    private MvcResult topUp(String token, long amount, String reference) throws Exception {
        String ref = reference == null ? "" : ",\"reference\":\"" + reference + "\"";
        return mockMvc.perform(post("/api/wallet/top-up").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":" + amount + ",\"phone\":\"+256772445019\",\"network\":\"MTN\""
                                + ref + "}"))
                .andReturn();
    }

    private long availableBalance(String token) throws Exception {
        return json(mockMvc.perform(get("/api/wallet").header("Authorization", bearer(token))).andReturn())
                .get("availableBalance").asLong();
    }

    private long platformBalance(String adminToken) throws Exception {
        return json(mockMvc.perform(get("/api/admin/stats").header("Authorization", bearer(adminToken)))
                .andReturn()).get("platformWalletBalance").asLong();
    }

    private String bookingJson(String tutorId, String scheduledAt, int duration) throws Exception {
        String unit = json(mockMvc.perform(get("/api/tutors/" + tutorId)).andReturn()).get("subjects").get(0).asText();
        return "{\"tutorId\":\"" + tutorId + "\",\"subject\":\"" + unit + "\",\"scheduledAt\":\"" + scheduledAt
                + "\",\"durationMinutes\":" + duration + "}";
    }

    private String book(String token, String tutorId, String scheduledAt, int duration) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/sessions").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingJson(tutorId, scheduledAt, duration)))
                .andReturn();
        assertThat(result.getResponse().getStatus())
                .as(result.getResponse().getContentAsString()).isEqualTo(200);
        return json(result).get("id").asText();
    }

    private void setStatus(String token, String sessionId, String status, int expected) throws Exception {
        MvcResult result = mockMvc.perform(patch("/api/sessions/" + sessionId + "/status")
                        .header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"" + status + "\"}"))
                .andReturn();
        assertThat(result.getResponse().getStatus())
                .as(result.getResponse().getContentAsString()).isEqualTo(expected);
    }

    private MvcResult dispute(String token, String sessionId) throws Exception {
        return mockMvc.perform(post("/api/sessions/" + sessionId + "/dispute")
                        .header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"The tutor never joined the session.\"}"))
                .andReturn();
    }

    private void moveIntoPast(String sessionId, int hours) {
        TutoringSession session = sessionRepository.findById(sessionId).orElseThrow();
        session.setScheduledAt(LocalDateTime.now(KAMPALA).minusHours(hours));
        sessionRepository.save(session);
    }

    private void assertLedgerMatchesBalance(String userId) {
        long ledger = transactionRepository.findByUser_IdOrderByCreatedAtDesc(userId).stream()
                .mapToLong(WalletTransaction::getAmount).sum();
        long balance = walletRepository.findById(userId).orElseThrow().getAvailableBalance();
        assertThat(ledger).as("ledger sum for " + userId).isEqualTo(balance);
    }

    private static String nextWeekdayAt(DayOfWeek day, int hour) {
        LocalDate date = LocalDate.now(KAMPALA).plusDays(1);
        while (date.getDayOfWeek() != day) {
            date = date.plusDays(1);
        }
        return date + String.format("T%02d:00:00", hour);
    }
}
