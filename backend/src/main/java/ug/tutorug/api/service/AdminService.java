package ug.tutorug.api.service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.config.AppProperties;
import ug.tutorug.api.domain.Announcement;
import ug.tutorug.api.domain.AssessedUnit;
import ug.tutorug.api.domain.AuditAction;
import ug.tutorug.api.domain.Escrow;
import ug.tutorug.api.domain.EscrowStatus;
import ug.tutorug.api.domain.Review;
import ug.tutorug.api.domain.SessionStatus;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.TutoringSession;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.domain.Wallet;
import ug.tutorug.api.domain.WalletTransaction;
import ug.tutorug.api.domain.WalletTransactionType;
import ug.tutorug.api.dto.request.CreateAnnouncementRequest;
import ug.tutorug.api.dto.response.AdminReviewResponse;
import ug.tutorug.api.dto.response.AdminSessionResponse;
import ug.tutorug.api.dto.response.AdminStatsResponse;
import ug.tutorug.api.dto.response.AdminUserDetailResponse;
import ug.tutorug.api.dto.response.AdminUserResponse;
import ug.tutorug.api.dto.response.AnnouncementResponse;
import ug.tutorug.api.dto.response.AssessedUnitResponse;
import ug.tutorug.api.dto.response.AdminAssessmentResponse;
import ug.tutorug.api.dto.response.AuditEntryResponse;
import ug.tutorug.api.dto.response.MessageResponse;
import ug.tutorug.api.dto.response.PlatformSettingsResponse;
import ug.tutorug.api.dto.response.MonthlyRevenueResponse;
import ug.tutorug.api.dto.response.SessionResponse;
import ug.tutorug.api.dto.response.TransactionResponse;
import ug.tutorug.api.dto.response.TutorResponse;
import ug.tutorug.api.dto.response.UserResponse;
import ug.tutorug.api.dto.response.WalletResponse;
import ug.tutorug.api.error.ApiException;
import ug.tutorug.api.service.assessment.AssessmentService;
import ug.tutorug.api.repository.AnnouncementRepository;
import ug.tutorug.api.repository.EscrowRepository;
import ug.tutorug.api.repository.ReviewRepository;
import ug.tutorug.api.repository.SessionMessageRepository;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.repository.SessionRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.repository.WalletRepository;
import ug.tutorug.api.repository.WalletTransactionRepository;
import ug.tutorug.api.security.CurrentUser;

@Service
public class AdminService {

    private static final String[] MONTH_NAMES =
            {"Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"};

    private final UserRepository userRepository;
    private final SessionRepository sessionRepository;
    private final WalletRepository walletRepository;
    private final WalletTransactionRepository transactionRepository;
    private final EscrowRepository escrowRepository;
    private final WalletService walletService;
    private final DtoMapper dtoMapper;
    private final CurrentUser currentUser;
    private final AppProperties properties;
    private final SessionService sessionService;
    private final ReviewRepository reviewRepository;
    private final ReviewService reviewService;
    private final SessionMessageRepository messageRepository;
    private final TutorProfileRepository tutorProfileRepository;
    private final AnnouncementRepository announcementRepository;
    private final AuditService auditService;
    private final PlatformSettingsService settingsService;
    private final NotificationService notificationService;
    private final AssessmentService assessmentService;

    public AdminService(
            UserRepository userRepository,
            SessionRepository sessionRepository,
            WalletRepository walletRepository,
            WalletTransactionRepository transactionRepository,
            EscrowRepository escrowRepository,
            WalletService walletService,
            DtoMapper dtoMapper,
            CurrentUser currentUser,
            AppProperties properties,
            SessionService sessionService,
            ReviewRepository reviewRepository,
            ReviewService reviewService,
            SessionMessageRepository messageRepository,
            TutorProfileRepository tutorProfileRepository,
            AnnouncementRepository announcementRepository,
            AuditService auditService,
            PlatformSettingsService settingsService,
            NotificationService notificationService,
            AssessmentService assessmentService) {
        this.assessmentService = assessmentService;
        this.sessionService = sessionService;
        this.reviewRepository = reviewRepository;
        this.reviewService = reviewService;
        this.messageRepository = messageRepository;
        this.tutorProfileRepository = tutorProfileRepository;
        this.announcementRepository = announcementRepository;
        this.auditService = auditService;
        this.settingsService = settingsService;
        this.notificationService = notificationService;
        this.userRepository = userRepository;
        this.sessionRepository = sessionRepository;
        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.escrowRepository = escrowRepository;
        this.walletService = walletService;
        this.dtoMapper = dtoMapper;
        this.currentUser = currentUser;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public AdminStatsResponse getStats() {
        requireAdmin();
        // Revenue is what the platform ledger actually received (fees and penalty
        // shares, each at the rate locked in when the session was booked).
        long platformRevenue = transactionRepository.sumAmountByUserAndType(
                WalletService.PLATFORM_ACCOUNT_ID, WalletTransactionType.PLATFORM_FEE);
        long pendingEscrow = escrowRepository.sumAmountByStatus(EscrowStatus.HELD);
        long tutors = userRepository.countByRole(UserRole.TUTOR);
        long students = userRepository.countByRole(UserRole.STUDENT);

        return new AdminStatsResponse(
                platformRevenue,
                pendingEscrow,
                sessionRepository.count(),
                sessionRepository.countByStatus(SessionStatus.COMPLETED),
                sessionRepository.countByStatus(SessionStatus.CANCELLED),
                tutors,
                students,
                tutors + students,
                walletService.platformBalance());
    }

    @Transactional(readOnly = true)
    public List<AdminUserResponse> listUsers() {
        requireAdmin();
        List<User> users = userRepository.findByIdNotOrderByCreatedAtDesc(WalletService.PLATFORM_ACCOUNT_ID)
                .stream()
                .filter(u -> u.getRole() != UserRole.ADMIN)
                .toList();

        // Batch-load wallets and session counts instead of two queries per user.
        Map<String, Wallet> wallets = walletRepository
                .findAllById(users.stream().map(User::getId).toList()).stream()
                .collect(Collectors.toMap(Wallet::getId, w -> w));
        Map<String, Long> sessionCounts = new HashMap<>();
        for (Object[] row : sessionRepository.countGroupedByStudent()) {
            sessionCounts.merge((String) row[0], (Long) row[1], Long::sum);
        }
        for (Object[] row : sessionRepository.countGroupedByTutor()) {
            sessionCounts.merge((String) row[0], (Long) row[1], Long::sum);
        }

        return users.stream()
                .map(u -> toAdminUser(u, wallets.get(u.getId()), sessionCounts.getOrDefault(u.getId(), 0L)))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminSessionResponse> listSessions() {
        requireAdmin();
        Map<String, Escrow> escrows = escrowRepository.findAll().stream()
                .collect(Collectors.toMap(Escrow::getSessionId, e -> e));
        return sessionRepository.findAll().stream()
                .sorted(Comparator.comparing(
                        (TutoringSession s) -> s.getUpdatedAt() != null ? s.getUpdatedAt() : s.getCreatedAt(),
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .map(s -> toAdminSession(s, escrows.get(s.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MonthlyRevenueResponse> getMonthlyRevenue() {
        requireAdmin();
        ZoneId zone = ZoneId.of(properties.getTimeZone());
        YearMonth now = YearMonth.now(zone);
        YearMonth first = now.minusMonths(5);

        // Seed the last 6 months so they always appear, even with no data.
        Map<YearMonth, long[]> byMonth = new TreeMap<>();
        for (int i = 5; i >= 0; i--) {
            byMonth.put(now.minusMonths(i), new long[]{0, 0});
        }

        Instant from = first.atDay(1).atStartOfDay(zone).toInstant();
        for (WalletTransaction t : transactionRepository.findByUser_IdAndTypeAndCreatedAtGreaterThanEqual(
                WalletService.PLATFORM_ACCOUNT_ID, WalletTransactionType.PLATFORM_FEE, from)) {
            long[] entry = byMonth.get(YearMonth.from(t.getCreatedAt().atZone(zone)));
            if (entry == null) continue;
            entry[0] += t.getAmount();
        }
        for (TutoringSession s : sessionRepository.findByStatus(SessionStatus.COMPLETED)) {
            if (s.getScheduledAt() == null) continue;
            long[] entry = byMonth.get(YearMonth.from(s.getScheduledAt()));
            if (entry != null) entry[1] += 1;
        }

        List<MonthlyRevenueResponse> result = new ArrayList<>();
        byMonth.forEach((ym, values) -> result.add(new MonthlyRevenueResponse(
                MONTH_NAMES[ym.getMonthValue() - 1], values[0], values[1])));
        return result;
    }

    /** Most recent 500 transactions across all users (the admin table is not paginated yet). */
    @Transactional(readOnly = true)
    public List<TransactionResponse> listAllTransactions() {
        requireAdmin();
        return transactionRepository.findTop500ByOrderByCreatedAtDesc().stream()
                .map(TransactionResponse::from)
                .toList();
    }

    /** The platform ledger: fees and penalty shares received, and payouts made. */
    @Transactional(readOnly = true)
    public List<TransactionResponse> listPlatformTransactions() {
        requireAdmin();
        return transactionRepository.findByUser_IdOrderByCreatedAtDesc(WalletService.PLATFORM_ACCOUNT_ID)
                .stream()
                .map(TransactionResponse::from)
                .toList();
    }

    /** Pays platform revenue out of the platform ledger account. */
    @Transactional
    public WalletResponse withdrawPlatformFunds(long amount, String phone) {
        User admin = requireAdmin();
        WalletResponse result = walletService.withdrawPlatformFunds(amount, phone, admin);
        auditService.record(admin, AuditAction.PLATFORM_WITHDRAWAL, AuditService.TARGET_WALLET,
                WalletService.PLATFORM_ACCOUNT_ID, "Platform wallet",
                "UGX " + String.format("%,d", amount) + " paid out to " + phone);
        return result;
    }

    @Transactional
    public WalletResponse getPlatformWallet() {
        requireAdmin();
        return WalletResponse.from(walletService.platformWallet());
    }

    @Transactional
    public SessionResponse resolveDispute(String sessionId, String outcome, String note) {
        User admin = requireAdmin();
        SessionResponse result = sessionService.resolveDispute(sessionId, outcome, note, admin);
        TutoringSession session = sessionRepository.findById(sessionId).orElseThrow();
        String normalized = outcome == null ? "" : outcome.trim().toUpperCase();
        auditService.record(admin, AuditAction.DISPUTE_RESOLVED, AuditService.TARGET_SESSION,
                sessionId, sessionLabel(session),
                ("PAY_TUTOR".equals(normalized) ? "Paid the tutor" : "Refunded the student")
                        + (note == null || note.isBlank() ? "" : ": " + note.trim()));
        return result;
    }

    // ── users ────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public AdminUserDetailResponse getUser(String id) {
        requireAdmin();
        User user = findUser(id);
        List<TutoringSession> sessions = sessionRepository.findByStudent_IdOrTutor_Id(id, id).stream()
                .sorted(Comparator.comparing(TutoringSession::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
        Map<String, Escrow> escrows = escrowRepository
                .findAllById(sessions.stream().map(TutoringSession::getId).toList()).stream()
                .collect(Collectors.toMap(Escrow::getSessionId, e -> e));
        return new AdminUserDetailResponse(
                toAdminUser(user, walletRepository.findById(id).orElse(null), sessions.size()),
                sessions.stream().map(s -> toAdminSession(s, escrows.get(s.getId()))).toList(),
                transactionRepository.findByUser_IdOrderByCreatedAtDesc(id).stream()
                        .map(TransactionResponse::from).toList(),
                reviewRepository.findInvolving(id).stream().map(AdminReviewResponse::from).toList());
    }

    @Transactional
    public AdminUserResponse suspendUser(String id, String reason) {
        User admin = requireAdmin();
        User user = findUser(id);
        if (user.getId().equals(admin.getId())) {
            throw ApiException.badRequest("You cannot suspend your own account.");
        }
        if (user.getRole() == UserRole.ADMIN) {
            throw ApiException.badRequest("Admin accounts cannot be suspended.");
        }
        if (user.isSuspended()) {
            throw ApiException.conflict("This account is already suspended.");
        }
        String cleaned = cleanReason(reason);
        user.setSuspended(true);
        user.setSuspendedReason(cleaned);
        user.setSuspendedAt(Instant.now());
        userRepository.save(user);
        auditService.record(admin, AuditAction.USER_SUSPENDED, AuditService.TARGET_USER,
                user.getId(), userLabel(user), cleaned);
        return adminUser(user);
    }

    @Transactional
    public AdminUserResponse reactivateUser(String id) {
        User admin = requireAdmin();
        User user = findUser(id);
        if (!user.isSuspended()) {
            throw ApiException.conflict("This account is not suspended.");
        }
        String previousReason = user.getSuspendedReason();
        user.setSuspended(false);
        user.setSuspendedReason(null);
        user.setSuspendedAt(null);
        userRepository.save(user);
        auditService.record(admin, AuditAction.USER_REACTIVATED, AuditService.TARGET_USER,
                user.getId(), userLabel(user),
                previousReason == null ? null : "Was suspended for: " + previousReason);
        return adminUser(user);
    }

    @Transactional(readOnly = true)
    public List<AdminAssessmentResponse> listAssessments(String userId) {
        requireAdmin();
        return assessmentService.forAdmin(findUser(userId).getId());
    }

    @Transactional(readOnly = true)
    public AssessmentService.Download downloadAssessmentDocument(String documentId) {
        requireAdmin();
        return assessmentService.download(documentId);
    }

    /** Verifying also approves every unit the tutor has passed, which makes the scores public. */
    @Transactional
    public AdminUserResponse setTutorVerified(String id, boolean verified) {
        User admin = requireAdmin();
        User user = findUser(id);
        TutorProfile profile = requireTutorProfile(user);
        String details = null;
        if (verified) {
            List<String> missing = missingProfileItems(user, profile);
            if (!missing.isEmpty()) {
                throw ApiException.badRequest("Profile incomplete: " + String.join(", ", missing) + ".");
            }
            List<AssessedUnit> approved = profile.getAssessedUnits().stream().map(AssessedUnit::approve).toList();
            profile.getAssessedUnits().clear();
            profile.getAssessedUnits().addAll(approved);
            details = "Assessed: " + approved.stream().map(u -> u.score() + "% in " + u.unit())
                    .collect(Collectors.joining(", "));
            profile.setVerified(true);
            profile.setVettingNote(null);
            profile.setVettingNoteAt(null);
        } else {
            boolean wasFeatured = profile.isFeatured();
            profile.setVerified(false);
            profile.setFeatured(false);
            if (wasFeatured) {
                auditService.record(admin, AuditAction.TUTOR_UNFEATURED, AuditService.TARGET_USER,
                        user.getId(), userLabel(user), "Removed because the tutor was unverified");
            }
        }
        tutorProfileRepository.save(profile);
        auditService.record(admin, verified ? AuditAction.TUTOR_VERIFIED : AuditAction.TUTOR_UNVERIFIED,
                AuditService.TARGET_USER, user.getId(), userLabel(user), details);
        return adminUser(user);
    }

    /**
     * Approves or rejects one passed unit. Rejecting removes the pass, so the tutor
     * has to take a new quiz before students can book that unit.
     */
    @Transactional
    public AdminUserResponse decideTutorUnit(String id, String unit, boolean approved) {
        User admin = requireAdmin();
        User user = findUser(id);
        TutorProfile profile = requireTutorProfile(user);
        AssessedUnit passed = profile.getAssessedUnits().stream()
                .filter(u -> u.unit().equalsIgnoreCase(unit.trim())).findFirst()
                .orElseThrow(() -> ApiException.notFound("This tutor has not passed an assessment in that unit."));
        if (approved && !profile.isVerified()) {
            throw ApiException.badRequest("Verify the tutor first. That approves every unit they have passed.");
        }
        if (approved && passed.approved()) return adminUser(user);
        profile.getAssessedUnits().remove(passed);
        if (approved) profile.getAssessedUnits().add(passed.approve());
        tutorProfileRepository.save(profile);
        auditService.record(admin, approved ? AuditAction.TUTOR_UNIT_APPROVED : AuditAction.TUTOR_UNIT_REJECTED,
                AuditService.TARGET_USER, user.getId(), userLabel(user), passed.score() + "% in " + passed.unit());
        return adminUser(user);
    }

    @Transactional
    public AdminUserResponse setTutorFeatured(String id, boolean featured) {
        User admin = requireAdmin();
        User user = findUser(id);
        TutorProfile profile = requireTutorProfile(user);
        if (featured && !profile.isVerified()) {
            throw ApiException.badRequest("Only verified tutors can be featured.");
        }
        profile.setFeatured(featured);
        tutorProfileRepository.save(profile);
        auditService.record(admin, featured ? AuditAction.TUTOR_FEATURED : AuditAction.TUTOR_UNFEATURED,
                AuditService.TARGET_USER, user.getId(), userLabel(user), null);
        return adminUser(user);
    }

    /** Sends a tutor back to fix their profile: unverifies, unfeatures, stores and emails the note. */
    @Transactional
    public AdminUserResponse requestTutorChanges(String id, String note) {
        User admin = requireAdmin();
        User user = findUser(id);
        TutorProfile profile = requireTutorProfile(user);
        String cleaned = note == null ? "" : note.trim();
        if (cleaned.length() < 3 || cleaned.length() > 500) {
            throw ApiException.badRequest("Write a note of 3 to 500 characters.",
                    "note", "Use between 3 and 500 characters.");
        }
        profile.setVerified(false);
        profile.setFeatured(false);
        profile.setVettingNote(cleaned);
        profile.setVettingNoteAt(Instant.now());
        tutorProfileRepository.save(profile);
        notificationService.tutorChangesRequested(user.getEmail(), user.getFullName(), cleaned);
        auditService.record(admin, AuditAction.TUTOR_CHANGES_REQUESTED, AuditService.TARGET_USER,
                user.getId(), userLabel(user), cleaned);
        return adminUser(user);
    }

    /** What still blocks verification, in the wording used by the API message. */
    static List<String> missingProfileItems(User user, TutorProfile profile) {
        List<String> missing = new ArrayList<>();
        String bio = user.getBio() == null ? "" : user.getBio().trim();
        if (bio.length() < 40) missing.add("a bio of at least 40 characters");
        if (profile.getSubjects() == null || profile.getSubjects().stream().noneMatch(sub -> sub != null && !sub.isBlank())) {
            missing.add("at least one subject");
        }
        if (profile.getHourlyRate() <= 0) missing.add("an hourly rate");
        if (availableDays(profile) == 0) missing.add("weekly availability");
        if (profile.getAssessedUnits().isEmpty()) missing.add("a passed course unit assessment");
        return missing;
    }

    static int availableDays(TutorProfile profile) {
        if (profile.getAvailability() == null) return 0;
        return (int) profile.getAvailability().stream()
                .filter(slot -> slot != null && slot.isEnabled())
                .map(slot -> slot.getDay())
                .distinct()
                .count();
    }

    @Transactional
    public AdminUserResponse adjustWallet(String id, long amount, String reason) {
        User admin = requireAdmin();
        User user = findUser(id);
        if (user.getRole() == UserRole.ADMIN) {
            throw ApiException.badRequest("Only student and tutor wallets can be adjusted.");
        }
        String cleaned = cleanReason(reason);
        walletService.adminAdjust(user, amount, cleaned);
        auditService.record(admin, AuditAction.WALLET_ADJUSTED, AuditService.TARGET_USER,
                user.getId(), userLabel(user),
                (amount > 0 ? "Credited" : "Debited") + " UGX " + String.format("%,d", Math.abs(amount))
                        + ": " + cleaned);
        return adminUser(user);
    }

    // ── sessions ─────────────────────────────────────────────────────────────

    @Transactional
    public AdminSessionResponse cancelSession(String id, String reason) {
        User admin = requireAdmin();
        String cleaned = cleanReason(reason);
        TutoringSession session = sessionService.adminCancel(id, cleaned);
        auditService.record(admin, AuditAction.SESSION_CANCELLED, AuditService.TARGET_SESSION,
                session.getId(), sessionLabel(session), cleaned);
        return toAdminSession(session, escrowRepository.findById(session.getId()).orElse(null));
    }

    @Transactional(readOnly = true)
    public List<MessageResponse> listSessionMessages(String id) {
        requireAdmin();
        if (!sessionRepository.existsById(id)) {
            throw ApiException.notFound("We could not find that session.");
        }
        return messageRepository.findBySession_IdOrderByCreatedAtAsc(id).stream()
                .map(MessageResponse::from)
                .toList();
    }

    // ── reviews ──────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<AdminReviewResponse> listReviews() {
        requireAdmin();
        return reviewRepository.findAllForModeration().stream().map(AdminReviewResponse::from).toList();
    }

    @Transactional
    public AdminReviewResponse hideReview(String id, String reason) {
        User admin = requireAdmin();
        Review review = findReview(id);
        if (review.isHidden()) {
            throw ApiException.conflict("This review is already hidden.");
        }
        String cleaned = cleanReason(reason);
        review.setHidden(true);
        review.setHiddenReason(cleaned);
        reviewRepository.save(review);
        reviewService.updateTutorRating(review.getTutor());
        auditService.record(admin, AuditAction.REVIEW_HIDDEN, AuditService.TARGET_REVIEW, review.getId(),
                reviewLabel(review), cleaned);
        return AdminReviewResponse.from(review);
    }

    @Transactional
    public AdminReviewResponse restoreReview(String id) {
        User admin = requireAdmin();
        Review review = findReview(id);
        if (!review.isHidden()) {
            throw ApiException.conflict("This review is not hidden.");
        }
        review.setHidden(false);
        review.setHiddenReason(null);
        reviewRepository.save(review);
        reviewService.updateTutorRating(review.getTutor());
        auditService.record(admin, AuditAction.REVIEW_RESTORED, AuditService.TARGET_REVIEW, review.getId(),
                reviewLabel(review), null);
        return AdminReviewResponse.from(review);
    }

    // ── announcements ────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<AnnouncementResponse> listAnnouncements() {
        requireAdmin();
        return announcementRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(AnnouncementResponse::from)
                .toList();
    }

    @Transactional
    public AnnouncementResponse createAnnouncement(CreateAnnouncementRequest request) {
        User admin = requireAdmin();
        String title = request.title().trim();
        String body = request.body().trim();
        if (title.length() < 3) {
            throw ApiException.badRequest("Use between 3 and 120 characters.", "title",
                    "Use between 3 and 120 characters.");
        }
        if (body.length() < 3) {
            throw ApiException.badRequest("Use between 3 and 1,000 characters.", "body",
                    "Use between 3 and 1,000 characters.");
        }
        Instant expiresAt = parseExpiry(request.expiresAt());
        if (expiresAt != null && !expiresAt.isAfter(Instant.now())) {
            throw ApiException.badRequest("Choose an end time in the future.", "expiresAt",
                    "Choose an end time in the future.");
        }
        Announcement announcement = new Announcement();
        announcement.setTitle(title);
        announcement.setBody(body);
        announcement.setAudience(request.audience());
        announcement.setTone(request.tone());
        announcement.setActive(true);
        announcement.setCreatedAt(Instant.now());
        announcement.setExpiresAt(expiresAt);
        announcement.setCreatedById(admin.getId());
        announcement.setCreatedByName(admin.getFullName());
        announcementRepository.save(announcement);
        auditService.record(admin, AuditAction.ANNOUNCEMENT_PUBLISHED, AuditService.TARGET_ANNOUNCEMENT,
                announcement.getId(), title, "Audience: " + request.audience() + ", tone: " + request.tone());
        return AnnouncementResponse.from(announcement);
    }

    @Transactional
    public AnnouncementResponse endAnnouncement(String id) {
        User admin = requireAdmin();
        Announcement announcement = findAnnouncement(id);
        if (!announcement.isActive()) {
            throw ApiException.conflict("This announcement has already ended.");
        }
        announcement.setActive(false);
        announcementRepository.save(announcement);
        auditService.record(admin, AuditAction.ANNOUNCEMENT_ENDED, AuditService.TARGET_ANNOUNCEMENT,
                announcement.getId(), announcement.getTitle(), null);
        return AnnouncementResponse.from(announcement);
    }

    @Transactional
    public void deleteAnnouncement(String id) {
        User admin = requireAdmin();
        Announcement announcement = findAnnouncement(id);
        announcementRepository.delete(announcement);
        auditService.record(admin, AuditAction.ANNOUNCEMENT_DELETED, AuditService.TARGET_ANNOUNCEMENT,
                announcement.getId(), announcement.getTitle(), null);
    }

    // ── settings & audit ─────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public PlatformSettingsResponse getSettings() {
        requireAdmin();
        return settingsService.current();
    }

    @Transactional
    public PlatformSettingsResponse updateSettings(int platformFeePercent) {
        User admin = requireAdmin();
        int previous = settingsService.platformFeePercent();
        settingsService.setPlatformFeePercent(platformFeePercent, admin.getId());
        auditService.record(admin, AuditAction.SETTINGS_UPDATED, AuditService.TARGET_SETTINGS,
                "platformFeePercent", "Platform fee",
                "Platform fee changed from " + previous + "% to " + platformFeePercent + "% (new bookings only)");
        return settingsService.current();
    }

    @Transactional(readOnly = true)
    public List<AuditEntryResponse> listAuditLog() {
        requireAdmin();
        return auditService.latest();
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private User requireAdmin() {
        User user = currentUser.requireUser();
        if (user.getRole() != UserRole.ADMIN || WalletService.PLATFORM_ACCOUNT_ID.equals(user.getId())) {
            throw ApiException.forbidden("Admin access required.");
        }
        return user;
    }

    private User findUser(String id) {
        if (WalletService.PLATFORM_ACCOUNT_ID.equals(id)) {
            throw ApiException.notFound("We could not find that user.");
        }
        return userRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("We could not find that user."));
    }

    private TutorProfile requireTutorProfile(User user) {
        if (user.getRole() != UserRole.TUTOR || user.getTutorProfile() == null) {
            throw ApiException.badRequest("Only tutors can be verified or featured.");
        }
        return user.getTutorProfile();
    }

    private Review findReview(String id) {
        return reviewRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("We could not find that review."));
    }

    private Announcement findAnnouncement(String id) {
        return announcementRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("We could not find that announcement."));
    }

    /** Validation already enforced 3–500 chars; this trims and re-checks after trimming. */
    private String cleanReason(String reason) {
        String cleaned = reason == null ? "" : reason.trim();
        if (cleaned.length() < 3 || cleaned.length() > 500) {
            throw ApiException.badRequest("Give a reason of 3 to 500 characters.",
                    "reason", "Use between 3 and 500 characters.");
        }
        return cleaned;
    }

    private Instant parseExpiry(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String value = raw.trim();
        try {
            return Instant.parse(value);
        } catch (DateTimeParseException ignored) {
            // fall through
        }
        try {
            return OffsetDateTime.parse(value).toInstant();
        } catch (DateTimeParseException ignored) {
            // fall through
        }
        try {
            return LocalDateTime.parse(value).atZone(ZoneId.of(properties.getTimeZone())).toInstant();
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest("Enter a valid end date and time.", "expiresAt",
                    "Enter a valid end date and time.");
        }
    }

    private static String userLabel(User user) {
        return user.getFullName() + " (" + user.getEmail() + ")";
    }

    private static String sessionLabel(TutoringSession session) {
        String when = session.getScheduledAt() == null ? ""
                : " · " + session.getScheduledAt().format(DateTimeFormatter.ofPattern("d MMM yyyy HH:mm"));
        return session.getSubject() + when + " · " + session.getStudent().getFullName()
                + " with " + session.getTutor().getFullName();
    }

    private static String reviewLabel(Review review) {
        return review.getRating() + "★ review of " + review.getTutor().getFullName()
                + " by " + review.getStudent().getFullName();
    }

    /** Single-user view with fresh wallet and session count. */
    private AdminUserResponse adminUser(User user) {
        long sessions = sessionRepository.countInvolving(user.getId());
        return toAdminUser(user, walletRepository.findById(user.getId()).orElse(null), sessions);
    }

    private AdminUserResponse toAdminUser(User user, Wallet wallet, long sessionCount) {
        TutorProfile profile = user.getRole() == UserRole.TUTOR ? user.getTutorProfile() : null;
        AdminUserResponse.TutorSummary tutor = profile == null ? null : new AdminUserResponse.TutorSummary(
                new ArrayList<>(profile.getSubjects()),
                profile.getHourlyRate(),
                profile.getRating(),
                profile.getReviewCount(),
                profile.getLocation(),
                profile.getYearsExperience(),
                availableDays(profile),
                profile.getAssessedUnits().stream().map(AssessedUnitResponse::from).toList());
        return new AdminUserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole().name(),
                user.getAvatarUrl(),
                user.getCreatedAt() == null ? null : user.getCreatedAt().toString(),
                sessionCount,
                wallet == null ? null : WalletResponse.from(wallet),
                user.getPhone(),
                user.getBio(),
                user.isSuspended(),
                user.getSuspendedReason(),
                user.getSuspendedAt() == null ? null : user.getSuspendedAt().toString(),
                profile != null && profile.isVerified(),
                profile != null && profile.isFeatured(),
                tutor,
                profile == null ? null : profile.getVettingNote(),
                profile == null || profile.getVettingNoteAt() == null ? null : profile.getVettingNoteAt().toString());
    }

    /** Platform fee comes from the escrow snapshot taken at booking, not today's config. */
    private AdminSessionResponse toAdminSession(TutoringSession s, Escrow escrow) {
        long fee = s.getFee() == null ? 0L : s.getFee();
        long platformFee = escrow != null
                ? escrow.getAmount() - escrow.getTutorNet()
                : Math.round((fee * settingsService.platformFeePercent()) / 100.0);
        TutorResponse tutor = dtoMapper.toTutor(s.getTutor(), List.of());
        UserResponse student = UserResponse.from(s.getStudent());
        String scheduledAt = s.getScheduledAt() == null ? null
                : s.getScheduledAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
        return new AdminSessionResponse(
                s.getId(),
                student,
                tutor,
                s.getSubject(),
                scheduledAt,
                s.getStatus().name(),
                s.getFee(),
                platformFee,
                s.getCreatedAt() == null ? null : s.getCreatedAt().toString(),
                s.getUpdatedAt() == null ? null : s.getUpdatedAt().toString(),
                s.getDurationMinutes(),
                s.getCancelledBy(),
                s.getCancellationReason(),
                s.getDisputedBy(),
                s.getDisputeReason(),
                s.getDisputeResolution());
    }
}
