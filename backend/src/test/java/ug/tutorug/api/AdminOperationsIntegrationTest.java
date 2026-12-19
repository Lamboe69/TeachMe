package ug.tutorug.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import ug.tutorug.api.domain.Announcement;
import ug.tutorug.api.domain.AssessedUnit;
import ug.tutorug.api.domain.AvailabilitySlot;
import ug.tutorug.api.domain.Review;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.domain.WalletTransaction;
import ug.tutorug.api.domain.WalletTransactionType;
import ug.tutorug.api.repository.AnnouncementRepository;
import ug.tutorug.api.repository.EscrowRepository;
import ug.tutorug.api.repository.ReviewRepository;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.repository.WalletRepository;
import ug.tutorug.api.repository.WalletTransactionRepository;

/**
 * Admin console v2 operations: suspension, tutor badges, wallet adjustments,
 * admin cancellation, review moderation, announcements, runtime settings and
 * the audit log.
 *
 * <p>Shares the Spring context (and in-memory database) with the other
 * integration tests, so every test creates its own students and tutors and
 * restores any global setting it changes.
 */
@SpringBootTest
@ActiveProfiles("dev")
@AutoConfigureMockMvc
@Import(TestDataSeeder.class)
class AdminOperationsIntegrationTest {

    private static final ZoneId KAMPALA = ZoneId.of("Africa/Kampala");

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private TutorProfileRepository tutorProfileRepository;
    @Autowired private ReviewRepository reviewRepository;
    @Autowired private WalletRepository walletRepository;
    @Autowired private WalletTransactionRepository transactionRepository;
    @Autowired private EscrowRepository escrowRepository;
    @Autowired private AnnouncementRepository announcementRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private TransactionTemplate transactionTemplate;

    // ── suspension ───────────────────────────────────────────────────────────

    @Test
    void suspensionBlocksLoginAndTokensAndHidesTheTutorUntilReactivated() throws Exception {
        String admin = adminToken();
        Tutor tutor = freshTutor();
        String tutorToken = login(tutor.email());
        assertThat(status(get("/api/auth/me"), tutorToken)).isEqualTo(200);

        MvcResult suspended = send(post("/api/admin/users/" + tutor.id() + "/suspend"), admin,
                "{\"reason\":\"Repeated no-shows reported by students\"}");
        assertThat(suspended.getResponse().getStatus()).as(body(suspended)).isEqualTo(200);
        JsonNode user = json(suspended);
        assertThat(user.get("suspended").asBoolean()).isTrue();
        assertThat(user.get("suspendedReason").asText()).isEqualTo("Repeated no-shows reported by students");
        assertThat(user.get("suspendedAt").isNull()).isFalse();
        assertThat(user.get("tutor").get("hourlyRate").asLong()).isEqualTo(40_000);

        // Login refused with the agreed message; the old token stops working.
        MvcResult refused = loginResult(tutor.email());
        assertThat(refused.getResponse().getStatus()).isEqualTo(403);
        assertThat(json(refused).get("message").asText())
                .isEqualTo("This account has been suspended. Contact support.");
        assertThat(status(get("/api/auth/me"), tutorToken)).isIn(401, 403);

        // Hidden from search, profile 404s, and cannot be booked.
        assertThat(json(mockMvc.perform(get("/api/tutors?search=" + tutor.name())).andReturn())
                .get("totalElements").asInt()).isZero();
        assertThat(mockMvc.perform(get("/api/tutors/" + tutor.id())).andReturn().getResponse().getStatus())
                .isEqualTo(404);
        String student = freshStudent();
        topUp(student, 100_000);
        MvcResult booking = send(post("/api/sessions"), student,
                bookingJson(tutor.id(), nextWeekdayAt(DayOfWeek.TUESDAY, 10)));
        assertThat(booking.getResponse().getStatus()).isEqualTo(404);

        // Suspending twice conflicts; admins cannot be suspended.
        assertThat(send(post("/api/admin/users/" + tutor.id() + "/suspend"), admin,
                "{\"reason\":\"again\"}").getResponse().getStatus()).isEqualTo(409);
        String adminId = userIdOf(admin);
        assertThat(send(post("/api/admin/users/" + adminId + "/suspend"), admin,
                "{\"reason\":\"self suspension\"}").getResponse().getStatus()).isEqualTo(400);
        assertThat(send(post("/api/admin/users/" + tutor.id() + "/suspend"), admin,
                "{\"reason\":\"x\"}").getResponse().getStatus()).isEqualTo(400);

        // Reactivation restores everything.
        MvcResult reactivated = send(post("/api/admin/users/" + tutor.id() + "/reactivate"), admin, null);
        assertThat(reactivated.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(reactivated).get("suspended").asBoolean()).isFalse();
        assertThat(status(get("/api/auth/me"), tutorToken)).isEqualTo(200);
        assertThat(loginResult(tutor.email()).getResponse().getStatus()).isEqualTo(200);
        assertThat(json(mockMvc.perform(get("/api/tutors?search=" + tutor.name())).andReturn())
                .get("totalElements").asInt()).isEqualTo(1);

        // The user detail endpoint reports the same state.
        MvcResult detail = send(get("/api/admin/users/" + tutor.id()), admin, null);
        assertThat(detail.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(detail).get("user").get("suspended").asBoolean()).isFalse();
        assertThat(json(detail).get("sessions").isArray()).isTrue();
        assertThat(json(detail).get("transactions").isArray()).isTrue();
        assertThat(json(detail).get("reviews").isArray()).isTrue();

        // Both actions were audited.
        JsonNode audit = json(send(get("/api/admin/audit-log"), admin, null));
        List<String> actions = new ArrayList<>();
        audit.forEach(e -> {
            if (tutor.id().equals(e.get("targetId").asText())) actions.add(e.get("action").asText());
        });
        assertThat(actions).containsExactly("USER_REACTIVATED", "USER_SUSPENDED");
        JsonNode latest = audit.get(0);
        assertThat(latest.get("adminName").asText()).isEqualTo("Test Admin");
        assertThat(latest.get("targetType").asText()).isEqualTo("USER");
    }

    // ── verification and featuring ───────────────────────────────────────────

    @Test
    void onlyTutorsCanBeVerifiedOrFeaturedAndFeaturedTutorsListFirst() throws Exception {
        String admin = adminToken();
        String studentId = userIdOf(freshStudent());
        assertThat(send(post("/api/admin/users/" + studentId + "/verify"), admin, "{\"verified\":true}")
                .getResponse().getStatus()).isEqualTo(400);
        assertThat(send(post("/api/admin/users/" + studentId + "/feature"), admin, "{\"featured\":true}")
                .getResponse().getStatus()).isEqualTo(400);

        Tutor tutor = freshTutor();
        MvcResult verified = send(post("/api/admin/users/" + tutor.id() + "/verify"), admin,
                "{\"verified\":true}");
        assertThat(verified.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(verified).get("verified").asBoolean()).isTrue();
        JsonNode listed = json(mockMvc.perform(get("/api/tutors?search=" + tutor.name())).andReturn())
                .get("content").get(0);
        assertThat(listed.get("verified").asBoolean()).isTrue();
        assertThat(listed.get("featured").asBoolean()).isFalse();

        try {
            MvcResult featured = send(post("/api/admin/users/" + tutor.id() + "/feature"), admin,
                    "{\"featured\":true}");
            assertThat(json(featured).get("featured").asBoolean()).isTrue();
            // Our new tutor has no rating, yet sorts first because it is featured.
            JsonNode first = json(mockMvc.perform(get("/api/tutors")).andReturn()).get("content").get(0);
            assertThat(first.get("id").asText()).isEqualTo(tutor.id());
            assertThat(first.get("featured").asBoolean()).isTrue();
        } finally {
            send(post("/api/admin/users/" + tutor.id() + "/feature"), admin, "{\"featured\":false}");
        }
        assertThat(json(mockMvc.perform(get("/api/tutors")).andReturn()).get("content").get(0)
                .get("id").asText()).isNotEqualTo(tutor.id());
    }

    @Test
    void verificationRequiresACompleteProfileAndChangeRequestsUnverify() throws Exception {
        String admin = adminToken();
        // A brand-new tutor has no bio, subjects, rate or availability.
        String email = uniqueEmail("bare.tutor");
        MvcResult registered = register("Bare Tutor", email, "TUTOR");
        String bareId = json(registered).get("user").get("id").asText();
        MvcResult refused = send(post("/api/admin/users/" + bareId + "/verify"), admin, "{\"verified\":true}");
        assertThat(refused.getResponse().getStatus()).isEqualTo(400);
        assertThat(json(refused).get("message").asText()).isEqualTo(
                "Profile incomplete: a bio of at least 40 characters, at least one subject, "
                        + "an hourly rate, weekly availability, a passed course unit assessment.");
        JsonNode bare = json(send(get("/api/admin/users/" + bareId), admin, null)).get("user");
        assertThat(bare.get("verified").asBoolean()).isFalse();
        assertThat(bare.get("tutor").get("availableDays").asInt()).isZero();
        assertThat(bare.get("vettingNote").isNull()).isTrue();

        // Featuring an unverified tutor is refused.
        MvcResult featureRefused = send(post("/api/admin/users/" + bareId + "/feature"), admin,
                "{\"featured\":true}");
        assertThat(featureRefused.getResponse().getStatus()).isEqualTo(400);
        assertThat(json(featureRefused).get("message").asText()).isEqualTo("Only verified tutors can be featured.");

        // Request changes: stores the note, audits, keeps the tutor unverified.
        MvcResult changes = send(post("/api/admin/users/" + bareId + "/request-changes"), admin,
                "{\"note\":\"  Please add your subjects and a short bio.  \"}");
        assertThat(changes.getResponse().getStatus()).as(body(changes)).isEqualTo(200);
        JsonNode changed = json(changes);
        assertThat(changed.get("vettingNote").asText()).isEqualTo("Please add your subjects and a short bio.");
        assertThat(changed.get("vettingNoteAt").isNull()).isFalse();
        assertThat(changed.get("verified").asBoolean()).isFalse();
        JsonNode audit = json(send(get("/api/admin/audit-log"), admin, null)).get(0);
        assertThat(audit.get("action").asText()).isEqualTo("TUTOR_CHANGES_REQUESTED");
        assertThat(audit.get("targetId").asText()).isEqualTo(bareId);
        assertThat(send(post("/api/admin/users/" + bareId + "/request-changes"), admin, "{\"note\":\"x\"}")
                .getResponse().getStatus()).isEqualTo(400);

        // A complete profile verifies (clearing any note); featuring then works,
        // and unverifying also removes the featured flag.
        Tutor tutor = freshTutor();
        send(post("/api/admin/users/" + tutor.id() + "/request-changes"), admin,
                "{\"note\":\"Add a profile photo please.\"}");
        MvcResult verified = send(post("/api/admin/users/" + tutor.id() + "/verify"), admin, "{\"verified\":true}");
        assertThat(verified.getResponse().getStatus()).as(body(verified)).isEqualTo(200);
        JsonNode v = json(verified);
        assertThat(v.get("verified").asBoolean()).isTrue();
        assertThat(v.get("vettingNote").isNull()).isTrue();
        assertThat(v.get("tutor").get("availableDays").asInt()).isEqualTo(6);
        assertThat(json(send(post("/api/admin/users/" + tutor.id() + "/feature"), admin, "{\"featured\":true}"))
                .get("featured").asBoolean()).isTrue();
        JsonNode unverified = json(send(post("/api/admin/users/" + tutor.id() + "/verify"), admin,
                "{\"verified\":false}"));
        assertThat(unverified.get("verified").asBoolean()).isFalse();
        assertThat(unverified.get("featured").asBoolean()).isFalse();

        // Requesting changes on a verified, featured tutor removes both badges.
        send(post("/api/admin/users/" + tutor.id() + "/verify"), admin, "{\"verified\":true}");
        send(post("/api/admin/users/" + tutor.id() + "/feature"), admin, "{\"featured\":true}");
        JsonNode sentBack = json(send(post("/api/admin/users/" + tutor.id() + "/request-changes"), admin,
                "{\"note\":\"Your rate looks wrong.\"}"));
        assertThat(sentBack.get("verified").asBoolean()).isFalse();
        assertThat(sentBack.get("featured").asBoolean()).isFalse();
    }

    // ── wallet adjustments ───────────────────────────────────────────────────

    @Test
    void walletAdjustmentsAreLedgerBalancedOnBothSides() throws Exception {
        String admin = adminToken();
        String student = freshStudent();
        String studentId = userIdOf(student);
        topUp(student, 100_000);
        long platformBefore = platformBalance(admin);

        // Debit the user: money moves to the platform.
        MvcResult debit = send(post("/api/admin/users/" + studentId + "/wallet-adjustment"), admin,
                "{\"amount\":-30000,\"reason\":\"Reversal of duplicate top-up\"}");
        assertThat(debit.getResponse().getStatus()).as(body(debit)).isEqualTo(200);
        assertThat(json(debit).get("wallet").get("availableBalance").asLong()).isEqualTo(70_000);
        assertThat(platformBalance(admin)).isEqualTo(platformBefore + 30_000);

        // Credit the user: money comes from the platform.
        MvcResult credit = send(post("/api/admin/users/" + studentId + "/wallet-adjustment"), admin,
                "{\"amount\":10000,\"reason\":\"Goodwill credit\"}");
        assertThat(credit.getResponse().getStatus()).isEqualTo(200);
        assertThat(availableBalance(student)).isEqualTo(80_000);
        assertThat(platformBalance(admin)).isEqualTo(platformBefore + 20_000);

        List<WalletTransaction> legs = transactionRepository.findByUser_IdOrderByCreatedAtDesc(studentId).stream()
                .filter(t -> t.getType() == WalletTransactionType.ADJUSTMENT).toList();
        assertThat(legs).extracting(WalletTransaction::getAmount).containsExactlyInAnyOrder(-30_000L, 10_000L);
        assertThat(legs).extracting(WalletTransaction::getDescription)
                .contains("Adjustment: Goodwill credit", "Adjustment: Reversal of duplicate top-up");
        assertLedgerMatchesBalance(studentId);
        assertLedgerMatchesBalance("platform");

        // Overdrafts on either side are refused and change nothing.
        MvcResult tooMuchDebit = send(post("/api/admin/users/" + studentId + "/wallet-adjustment"), admin,
                "{\"amount\":-500000,\"reason\":\"Too large\"}");
        assertThat(tooMuchDebit.getResponse().getStatus()).isEqualTo(400);
        assertThat(json(tooMuchDebit).get("message").asText())
                .isEqualTo("The user's available balance is too low for this debit.");
        String adminId = userIdOf(admin);
        assertThat(send(post("/api/admin/users/" + adminId + "/wallet-adjustment"), admin,
                "{\"amount\":1000,\"reason\":\"Own wallet\"}").getResponse().getStatus()).isEqualTo(400);
        MvcResult tooMuchCredit = send(post("/api/admin/users/" + studentId + "/wallet-adjustment"), admin,
                "{\"amount\":" + (platformBalance(admin) + 1) + ",\"reason\":\"Too large\"}");
        assertThat(tooMuchCredit.getResponse().getStatus()).isEqualTo(400);
        assertThat(json(tooMuchCredit).get("message").asText())
                .isEqualTo("Platform balance is too low for this credit.");
        assertThat(send(post("/api/admin/users/" + studentId + "/wallet-adjustment"), admin,
                "{\"amount\":0,\"reason\":\"Nothing\"}").getResponse().getStatus()).isEqualTo(400);
        assertThat(availableBalance(student)).isEqualTo(80_000);
        assertLedgerMatchesBalance("platform");
    }

    // ── admin cancellation ───────────────────────────────────────────────────

    @Test
    void adminCancellationRefundsTheStudentInFull() throws Exception {
        String admin = adminToken();
        Tutor tutor = freshTutor();
        String tutorToken = login(tutor.email());
        String student = freshStudent();
        topUp(student, 100_000);

        String sessionId = book(student, tutor.id(), nextWeekdayAt(DayOfWeek.WEDNESDAY, 11));
        setStatus(tutorToken, sessionId, "ACCEPTED");
        assertThat(availableBalance(student)).isEqualTo(60_000);

        MvcResult cancelled = send(post("/api/admin/sessions/" + sessionId + "/cancel"), admin,
                "{\"reason\":\"Tutor reported a family emergency\"}");
        assertThat(cancelled.getResponse().getStatus()).as(body(cancelled)).isEqualTo(200);
        JsonNode session = json(cancelled);
        assertThat(session.get("status").asText()).isEqualTo("CANCELLED");
        assertThat(session.get("cancelledBy").asText()).isEqualTo("ADMIN");
        assertThat(session.get("cancellationReason").asText()).isEqualTo("Tutor reported a family emergency");

        assertThat(availableBalance(student)).isEqualTo(100_000);
        JsonNode wallet = json(send(get("/api/wallet"), student, null));
        assertThat(wallet.get("escrowBalance").asLong()).isZero();
        // No penalty for the tutor either.
        assertThat(availableBalance(tutorToken)).isZero();

        assertThat(send(post("/api/admin/sessions/" + sessionId + "/cancel"), admin,
                "{\"reason\":\"Second attempt\"}").getResponse().getStatus()).isEqualTo(409);

        MvcResult messages = send(get("/api/admin/sessions/" + sessionId + "/messages"), admin, null);
        assertThat(messages.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(messages).isArray()).isTrue();
    }

    // ── review moderation ────────────────────────────────────────────────────

    @Test
    void hidingAReviewRemovesItPubliclyAndRecomputesTheRating() throws Exception {
        String admin = adminToken();
        Tutor tutor = freshTutor();
        String studentId = userIdOf(freshStudent());
        String keptId = insertReview(tutor.id(), studentId, 5, "Brilliant and patient teacher.");
        String abusiveId = insertReview(tutor.id(), studentId, 1, "Rude review that breaks the rules.");

        MvcResult hidden = send(post("/api/admin/reviews/" + abusiveId + "/hide"), admin,
                "{\"reason\":\"Abusive language\"}");
        assertThat(hidden.getResponse().getStatus()).as(body(hidden)).isEqualTo(200);
        assertThat(json(hidden).get("hidden").asBoolean()).isTrue();
        assertThat(json(hidden).get("hiddenReason").asText()).isEqualTo("Abusive language");
        assertThat(json(hidden).get("tutor").get("id").asText()).isEqualTo(tutor.id());

        JsonNode profile = json(mockMvc.perform(get("/api/tutors/" + tutor.id())).andReturn());
        assertThat(profile.get("rating").asDouble()).isEqualTo(5.0);
        assertThat(profile.get("reviewCount").asInt()).isEqualTo(1);
        assertThat(profile.get("reviews")).extracting(r -> r.get("id").asText()).containsExactly(keptId);
        JsonNode publicReviews = json(mockMvc.perform(get("/api/tutors/" + tutor.id() + "/reviews")).andReturn());
        assertThat(publicReviews).extracting(r -> r.get("id").asText()).containsExactly(keptId);

        // Admins still see it.
        JsonNode all = json(send(get("/api/admin/reviews"), admin, null));
        JsonNode adminView = null;
        for (JsonNode r : all) if (r.get("id").asText().equals(abusiveId)) adminView = r;
        assertThat(adminView).isNotNull();
        assertThat(adminView.get("hidden").asBoolean()).isTrue();

        MvcResult restored = send(post("/api/admin/reviews/" + abusiveId + "/restore"), admin, null);
        assertThat(restored.getResponse().getStatus()).isEqualTo(200);
        profile = json(mockMvc.perform(get("/api/tutors/" + tutor.id())).andReturn());
        assertThat(profile.get("rating").asDouble()).isEqualTo(3.0);
        assertThat(profile.get("reviewCount").asInt()).isEqualTo(2);
        assertThat(send(post("/api/admin/reviews/" + abusiveId + "/restore"), admin, null)
                .getResponse().getStatus()).isEqualTo(409);
    }

    // ── announcements ────────────────────────────────────────────────────────

    @Test
    void announcementsAreFilteredByAudienceAndCanBeEndedAndDeleted() throws Exception {
        String admin = adminToken();
        String all = createAnnouncement(admin, "Maintenance tonight", "ALL", null);
        String students = createAnnouncement(admin, "Exam season offer", "STUDENTS",
                Instant.now().plusSeconds(3600).toString());
        String tutors = createAnnouncement(admin, "Payout schedule", "TUTORS", null);
        String expired = createAnnouncement(admin, "Old news", "ALL", null);
        transactionTemplate.executeWithoutResult(tx -> {
            Announcement a = announcementRepository.findById(expired).orElseThrow();
            a.setExpiresAt(Instant.now().minusSeconds(60));
            announcementRepository.save(a);
        });

        String student = freshStudent();
        String tutorToken = login(freshTutor().email());
        assertThat(liveIds(student)).contains(all, students).doesNotContain(tutors, expired);
        assertThat(liveIds(tutorToken)).contains(all, tutors).doesNotContain(students, expired);
        assertThat(liveIds(admin)).contains(all, students, tutors).doesNotContain(expired);
        assertThat(mockMvc.perform(get("/api/announcements")).andReturn().getResponse().getStatus())
                .isEqualTo(401);

        MvcResult ended = send(post("/api/admin/announcements/" + all + "/end"), admin, null);
        assertThat(ended.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(ended).get("active").asBoolean()).isFalse();
        assertThat(liveIds(student)).doesNotContain(all).contains(students);

        assertThat(send(delete("/api/admin/announcements/" + students), admin, null)
                .getResponse().getStatus()).isEqualTo(204);
        assertThat(liveIds(student)).doesNotContain(students);
        JsonNode adminList = json(send(get("/api/admin/announcements"), admin, null));
        assertThat(adminList).extracting(a -> a.get("id").asText()).contains(all, tutors).doesNotContain(students);
        assertThat(adminList.get(0).get("createdByName").asText()).isEqualTo("Test Admin");

        assertThat(send(post("/api/admin/announcements"), admin,
                "{\"title\":\"x\",\"body\":\"Too short title\",\"audience\":\"ALL\",\"tone\":\"INFO\"}")
                .getResponse().getStatus()).isEqualTo(400);
        assertThat(send(post("/api/admin/announcements"), admin,
                "{\"title\":\"Past\",\"body\":\"Ends in the past\",\"audience\":\"ALL\",\"tone\":\"INFO\","
                        + "\"expiresAt\":\"2020-01-01T00:00:00Z\"}")
                .getResponse().getStatus()).isEqualTo(400);
    }

    // ── settings ─────────────────────────────────────────────────────────────

    @Test
    void platformFeeSettingAppliesToNewBookings() throws Exception {
        String admin = adminToken();
        JsonNode settings = json(send(get("/api/admin/settings"), admin, null));
        int original = settings.get("platformFeePercent").asInt();
        assertThat(settings.get("timeZone").asText()).isEqualTo("Africa/Kampala");

        assertThat(send(put("/api/admin/settings"), admin, "{\"platformFeePercent\":51}")
                .getResponse().getStatus()).isEqualTo(400);

        try {
            MvcResult updated = send(put("/api/admin/settings"), admin, "{\"platformFeePercent\":20}");
            assertThat(updated.getResponse().getStatus()).isEqualTo(200);
            assertThat(json(updated).get("platformFeePercent").asInt()).isEqualTo(20);

            Tutor tutor = freshTutor();
            String student = freshStudent();
            topUp(student, 100_000);
            String sessionId = book(student, tutor.id(), nextWeekdayAt(DayOfWeek.FRIDAY, 9));
            var escrow = escrowRepository.findById(sessionId).orElseThrow();
            assertThat(escrow.getPlatformFeePercent()).isEqualTo(20);
            assertThat(escrow.getTutorNet()).isEqualTo(32_000);

            JsonNode audit = json(send(get("/api/admin/audit-log"), admin, null));
            assertThat(audit.get(0).get("action").asText()).isEqualTo("SETTINGS_UPDATED");
        } finally {
            send(put("/api/admin/settings"), admin, "{\"platformFeePercent\":" + original + "}");
        }
    }

    // ── access control ───────────────────────────────────────────────────────

    @Test
    void nonAdminsCannotUseTheNewAdminEndpoints() throws Exception {
        String student = freshStudent();
        String id = userIdOf(student);
        String reason = "{\"reason\":\"Because I can\",\"note\":\"Because I can\"}";
        List<MockHttpServletRequestBuilder> requests = List.of(
                get("/api/admin/users/" + id),
                post("/api/admin/users/" + id + "/suspend"),
                post("/api/admin/users/" + id + "/reactivate"),
                post("/api/admin/users/" + id + "/verify"),
                post("/api/admin/users/" + id + "/feature"),
                post("/api/admin/users/" + id + "/request-changes"),
                post("/api/admin/users/" + id + "/wallet-adjustment"),
                post("/api/admin/sessions/x/cancel"),
                get("/api/admin/sessions/x/messages"),
                get("/api/admin/reviews"),
                post("/api/admin/reviews/x/hide"),
                post("/api/admin/reviews/x/restore"),
                get("/api/admin/announcements"),
                post("/api/admin/announcements"),
                post("/api/admin/announcements/x/end"),
                delete("/api/admin/announcements/x"),
                get("/api/admin/settings"),
                put("/api/admin/settings"),
                get("/api/admin/audit-log"));
        for (MockHttpServletRequestBuilder request : requests) {
            MvcResult result = send(request, student, reason);
            assertThat(result.getResponse().getStatus()).as(result.getRequest().getRequestURI()).isEqualTo(403);
        }
        assertThat(status(get("/api/announcements"), student)).isEqualTo(200);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private record Tutor(String id, String email, String name) {
    }

    /** A new tutor (UGX 40,000/h, available Mon–Sat 09:00–17:00) no other test touches. */
    private Tutor freshTutor() throws Exception {
        String name = "Zawadi" + UUID.randomUUID().toString().substring(0, 8);
        String email = uniqueEmail("tutor");
        MvcResult result = register(name + " Tester", email, "TUTOR");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        String id = json(result).get("user").get("id").asText();
        transactionTemplate.executeWithoutResult(tx -> {
            User user = userRepository.findById(id).orElseThrow();
            user.setBio("Physics graduate who has tutored first-year students for three years.");
            userRepository.save(user);
            TutorProfile profile = tutorProfileRepository.findById(id).orElseThrow();
            profile.setHourlyRate(40_000);
            profile.getSubjects().add("Physics");
            profile.setLocation("Kampala");
            profile.setVerified(true);
            profile.getAssessedUnits().add(new AssessedUnit("Physics", 82, Instant.now(), true));
            for (DayOfWeek day : DayOfWeek.values()) {
                if (day == DayOfWeek.SUNDAY) continue;
                AvailabilitySlot slot = new AvailabilitySlot();
                slot.setTutorProfile(profile);
                slot.setDay(day.getDisplayName(TextStyle.FULL, Locale.ENGLISH));
                slot.setEnabled(true);
                slot.setStart("09:00");
                slot.setEnd("17:00");
                profile.getAvailability().add(slot);
            }
            tutorProfileRepository.save(profile);
        });
        return new Tutor(id, email, name);
    }

    private String insertReview(String tutorId, String studentId, int rating, String comment) {
        return transactionTemplate.execute(tx -> {
            Review review = new Review();
            review.setTutor(userRepository.getReferenceById(tutorId));
            review.setStudent(userRepository.getReferenceById(studentId));
            review.setRating(rating);
            review.setComment(comment);
            review.setCreatedAt(Instant.now());
            return reviewRepository.save(review).getId();
        });
    }

    private String createAnnouncement(String admin, String title, String audience, String expiresAt)
            throws Exception {
        String expiry = expiresAt == null ? "null" : "\"" + expiresAt + "\"";
        MvcResult result = send(post("/api/admin/announcements"), admin,
                "{\"title\":\"" + title + "\",\"body\":\"Details for " + title + ".\",\"audience\":\""
                        + audience + "\",\"tone\":\"INFO\",\"expiresAt\":" + expiry + "}");
        assertThat(result.getResponse().getStatus()).as(body(result)).isEqualTo(200);
        JsonNode created = json(result);
        assertThat(created.get("active").asBoolean()).isTrue();
        assertThat(created.get("audience").asText()).isEqualTo(audience);
        return created.get("id").asText();
    }

    private List<String> liveIds(String token) throws Exception {
        MvcResult result = send(get("/api/announcements"), token, null);
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        List<String> ids = new ArrayList<>();
        json(result).forEach(a -> ids.add(a.get("id").asText()));
        return ids;
    }

    private MvcResult send(MockHttpServletRequestBuilder request, String token, String jsonBody)
            throws Exception {
        request.header("Authorization", "Bearer " + token);
        if (jsonBody != null) request.contentType(MediaType.APPLICATION_JSON).content(jsonBody);
        return mockMvc.perform(request).andReturn();
    }

    private int status(MockHttpServletRequestBuilder request, String token) throws Exception {
        return send(request, token, null).getResponse().getStatus();
    }

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(body(result));
    }

    private static String body(MvcResult result) throws Exception {
        return result.getResponse().getContentAsString(StandardCharsets.UTF_8);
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
        MvcResult result = register("Admin Ops Student", uniqueEmail("student"), "STUDENT");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        return json(result).get("token").asText();
    }

    private MvcResult loginResult(String email) throws Exception {
        return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Demo1234\"}"))
                .andReturn();
    }

    private String login(String email) throws Exception {
        MvcResult result = loginResult(email);
        assertThat(result.getResponse().getStatus()).as(body(result)).isEqualTo(200);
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
        return json(send(get("/api/auth/me"), token, null)).get("id").asText();
    }

    private void topUp(String token, long amount) throws Exception {
        MvcResult result = send(post("/api/wallet/top-up"), token,
                "{\"amount\":" + amount + ",\"phone\":\"+256772445019\",\"network\":\"MTN\"}");
        assertThat(result.getResponse().getStatus()).as(body(result)).isEqualTo(200);
    }

    private long availableBalance(String token) throws Exception {
        return json(send(get("/api/wallet"), token, null)).get("availableBalance").asLong();
    }

    private long platformBalance(String adminToken) throws Exception {
        return json(send(get("/api/admin/stats"), adminToken, null)).get("platformWalletBalance").asLong();
    }

    private static String bookingJson(String tutorId, String scheduledAt) {
        return "{\"tutorId\":\"" + tutorId + "\",\"subject\":\"Physics\",\"scheduledAt\":\"" + scheduledAt
                + "\",\"durationMinutes\":60}";
    }

    private String book(String token, String tutorId, String scheduledAt) throws Exception {
        MvcResult result = send(post("/api/sessions"), token, bookingJson(tutorId, scheduledAt));
        assertThat(result.getResponse().getStatus()).as(body(result)).isEqualTo(200);
        return json(result).get("id").asText();
    }

    private void setStatus(String token, String sessionId, String status) throws Exception {
        MvcResult result = send(patch("/api/sessions/" + sessionId + "/status"), token,
                "{\"status\":\"" + status + "\"}");
        assertThat(result.getResponse().getStatus()).as(body(result)).isEqualTo(200);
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
