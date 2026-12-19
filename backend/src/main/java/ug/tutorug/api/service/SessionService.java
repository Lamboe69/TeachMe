package ug.tutorug.api.service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import ug.tutorug.api.chat.ChatWebSocketHandler;
import ug.tutorug.api.config.AppProperties;
import ug.tutorug.api.domain.AssessedUnit;
import ug.tutorug.api.domain.AvailabilitySlot;
import ug.tutorug.api.domain.SessionMessage;
import ug.tutorug.api.domain.SessionStatus;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.TutoringSession;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.domain.Wallet;
import ug.tutorug.api.dto.request.CreateSessionRequest;
import ug.tutorug.api.dto.response.CancelPreviewResponse;
import ug.tutorug.api.dto.response.ChatTicketResponse;
import ug.tutorug.api.dto.response.MessageResponse;
import ug.tutorug.api.dto.response.SessionResponse;
import ug.tutorug.api.error.ApiException;
import ug.tutorug.api.repository.SessionMessageRepository;
import ug.tutorug.api.repository.SessionRepository;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.repository.WalletRepository;
import ug.tutorug.api.security.CurrentUser;
import ug.tutorug.api.security.JwtService;
import ug.tutorug.api.util.CancellationPolicy;
import ug.tutorug.api.util.Scheduling;

@Service
public class SessionService {

    private static final Logger log = LoggerFactory.getLogger(SessionService.class);

    /** Mutual-cancel requests expire after this many hours if not accepted. */
    private static final long MUTUAL_CANCEL_EXPIRY_HOURS = 24;

    /** Sessions auto-expire this many hours after their scheduled time with no confirmation. */
    private static final long NO_SHOW_EXPIRY_HOURS = 48;

    private static final Map<SessionStatus, List<SessionStatus>> ALLOWED_TRANSITIONS = Map.of(
            SessionStatus.REQUESTED, List.of(SessionStatus.ACCEPTED, SessionStatus.REJECTED,
                    SessionStatus.CANCELLED),
            SessionStatus.ACCEPTED, List.of(SessionStatus.COMPLETED, SessionStatus.CANCELLED),
            SessionStatus.COMPLETED, List.of(),
            SessionStatus.CANCELLED, List.of(),
            SessionStatus.REJECTED, List.of(),
            // Disputes are resolved only by an admin (AdminService.resolveDispute).
            SessionStatus.DISPUTED, List.of());

    /** Bookable lengths: 30 minutes to 4 hours, in 15-minute steps. */
    private static final int MIN_DURATION_MINUTES = 30;
    private static final int MAX_DURATION_MINUTES = 240;

    private final SessionRepository sessionRepository;
    private final SessionMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final WalletService walletService;
    private final CurrentUser currentUser;
    private final DtoMapper dtoMapper;
    private final AppProperties properties;
    private final JwtService jwtService;
    private final ChatWebSocketHandler chatWebSocketHandler;
    private final TutorProfileRepository tutorProfileRepository;
    private final NotificationService notificationService;
    private final TransactionTemplate transactionTemplate;

    public SessionService(
            SessionRepository sessionRepository,
            SessionMessageRepository messageRepository,
            UserRepository userRepository,
            WalletRepository walletRepository,
            WalletService walletService,
            CurrentUser currentUser,
            DtoMapper dtoMapper,
            AppProperties properties,
            JwtService jwtService,
            ChatWebSocketHandler chatWebSocketHandler,
            TutorProfileRepository tutorProfileRepository,
            NotificationService notificationService,
            PlatformTransactionManager transactionManager) {
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.transactionTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.sessionRepository = sessionRepository;
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.walletRepository = walletRepository;
        this.walletService = walletService;
        this.currentUser = currentUser;
        this.dtoMapper = dtoMapper;
        this.properties = properties;
        this.jwtService = jwtService;
        this.chatWebSocketHandler = chatWebSocketHandler;
        this.tutorProfileRepository = tutorProfileRepository;
        this.notificationService = notificationService;
    }

    // ── queries ──────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<SessionResponse> listMine() {
        User user = currentUser.requireUser();
        return sessionRepository.findByStudent_IdOrTutor_Id(user.getId(), user.getId()).stream()
                .sorted(Comparator.comparing(TutoringSession::getScheduledAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .map(dtoMapper::toSession)
                .toList();
    }

    @Transactional(readOnly = true)
    public SessionResponse get(String id) {
        User user = currentUser.requireUser();
        return dtoMapper.toSession(requireParticipant(id, user));
    }

    // ── cancel preview ───────────────────────────────────────────────────────

    /**
     * Returns the exact financial impact of cancelling this session RIGHT NOW,
     * without actually cancelling it. The frontend shows this to the user before
     * they confirm.
     */
    @Transactional
    public CancelPreviewResponse getCancelPreview(String id) {
        User actor = currentUser.requireUser();
        TutoringSession session = requireParticipant(id, actor);

        if (session.getStatus() != SessionStatus.ACCEPTED) {
            throw ApiException.badRequest("Penalty preview is only available for accepted sessions.");
        }
        requireCancellable(session);

        boolean isTutor = session.getTutor().getId().equals(actor.getId());
        long fee = session.getFee() == null ? 0L : session.getFee();
        Wallet actorWallet = walletService.getOrCreate(actor.getId());
        int priorCancels = actorWallet.getAcceptedCancellationCount();

        CancellationPolicy.Preview preview = isTutor
                ? CancellationPolicy.tutorCancel(fee, session.getScheduledAt(), zone(), priorCancels)
                : CancellationPolicy.studentCancel(fee, session.getScheduledAt(), zone(), priorCancels);

        boolean mutualPending = session.getMutualCancelRequestedBy() != null
                && !session.getMutualCancelRequestedBy().equals(actor.getId())
                && session.getMutualCancelRequestedAt() != null
                && session.getMutualCancelRequestedAt()
                        .isAfter(Instant.now().minus(MUTUAL_CANCEL_EXPIRY_HOURS, ChronoUnit.HOURS));

        return CancelPreviewResponse.from(isTutor ? "TUTOR" : "STUDENT", preview, mutualPending);
    }

    // ── create ───────────────────────────────────────────────────────────────

    @Transactional
    public SessionResponse create(CreateSessionRequest request) {
        User student = currentUser.requireUser();

        User tutor = userRepository.findById(request.tutorId())
                .filter(u -> u.getRole() == UserRole.TUTOR && !u.isSuspended())
                // Nobody can be booked before an admin has verified them.
                .filter(u -> u.getTutorProfile() != null && u.getTutorProfile().isPublic())
                .orElseThrow(() -> ApiException.notFound("We could not find that tutor."));

        if (tutor.getId().equals(student.getId())) {
            throw ApiException.badRequest("You cannot book a session with yourself.");
        }

        // Being verified in one unit does not allow a tutor to be booked for another.
        String unit = tutor.getTutorProfile().teachableUnits().stream()
                .map(AssessedUnit::unit)
                .filter(u -> u.equalsIgnoreCase(request.subject().trim()))
                .findFirst()
                .orElseThrow(() -> ApiException.badRequest("This tutor is not verified to teach that course unit.",
                        "subject", "Choose one of the tutor's verified units."));

        LocalDateTime scheduled = Scheduling.parseScheduledAt(request.scheduledAt());
        if (scheduled == null) {
            throw ApiException.badRequest("Please choose a valid date and time.",
                    "scheduledAt", "Please choose a valid date and time.");
        }
        if (!scheduled.isAfter(LocalDateTime.now(zone()))) {
            throw ApiException.badRequest("Please choose a date and time in the future.",
                    "scheduledAt", "Please choose a date and time in the future.");
        }

        TutorProfile profile = tutor.getTutorProfile();
        boolean hasAvailability = profile != null
                && profile.getAvailability().stream().anyMatch(AvailabilitySlot::isEnabled);
        if (!hasAvailability) {
            throw ApiException.badRequest("This tutor has not published any available times yet.",
                    "scheduledAt", "Booking opens once the tutor publishes their availability.");
        }

        List<String> availableTimes = Scheduling.forDay(
                profile.getAvailability(), Scheduling.weekdayForDate(scheduled.toLocalDate()));
        if (!availableTimes.contains(Scheduling.timeOf(scheduled))) {
            throw ApiException.badRequest("That time is outside the tutor's availability.",
                    "scheduledAt", "Choose a time the tutor has marked as available.");
        }

        LocalDateTime requestedSlot = scheduled.truncatedTo(ChronoUnit.MINUTES);
        boolean duplicate = sessionRepository
                .findByTutor_IdAndStudent_IdAndStatus(tutor.getId(), student.getId(),
                        SessionStatus.REQUESTED)
                .stream()
                .anyMatch(existing -> existing.getScheduledAt() != null
                        && existing.getScheduledAt().truncatedTo(ChronoUnit.MINUTES)
                                .equals(requestedSlot));
        if (duplicate) {
            throw ApiException.conflict(
                    "You already have a pending request for that tutor at that time.");
        }

        int duration = request.durationMinutes() == null ? 60 : request.durationMinutes();
        if (duration < MIN_DURATION_MINUTES || duration > MAX_DURATION_MINUTES || duration % 15 != 0) {
            throw ApiException.badRequest("Choose a session length between 30 minutes and 4 hours.",
                    "durationMinutes", "Choose a session length between 30 minutes and 4 hours.");
        }
        long fee = computeFee(profile.getHourlyRate(), duration);
        if (fee <= 0) {
            throw ApiException.badRequest(
                    "This tutor has not set their hourly rate yet, so they cannot be booked.",
                    "tutorId", "This tutor has not set their hourly rate yet.");
        }
        LocalDateTime slotEnd = scheduled.plusMinutes(duration);
        if (sessionRepository.tutorHasOverlap(tutor.getId(), scheduled, slotEnd, "")) {
            throw ApiException.conflict(
                    "That tutor already has an accepted session at that time. Please choose a different slot.");
        }

        TutoringSession session = new TutoringSession();
        session.setStudent(student);
        session.setTutor(tutor);
        session.setSubject(unit);
        session.setScheduledAt(scheduled);
        session.setDurationMinutes(duration);
        session.setStatus(SessionStatus.REQUESTED);
        session.setMessage(blankToNull(request.message()));
        session.setFee(fee);
        session.setCreatedAt(Instant.now());
        session.setUpdatedAt(Instant.now());
        sessionRepository.save(session);

        walletService.holdSessionFunds(session);
        notificationService.sessionRequested(session);
        return dtoMapper.toSession(session);
    }

    // ── status update ────────────────────────────────────────────────────────

    @Transactional
    public SessionResponse updateStatus(String id, String status, String reason,
            String cancellationReason) {
        User actor = currentUser.requireUser();
        TutoringSession session = sessionRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("We could not find that session."));

        boolean isTutor = session.getTutor().getId().equals(actor.getId());
        boolean isStudent = session.getStudent().getId().equals(actor.getId());
        if (!isTutor && !isStudent) {
            throw ApiException.forbidden("You do not have permission to update this session.");
        }

        SessionStatus next;
        try {
            next = SessionStatus.valueOf(status.trim().toUpperCase());
        } catch (RuntimeException ex) {
            throw ApiException.badRequest("That session status is not supported.");
        }
        if (next != SessionStatus.ACCEPTED && next != SessionStatus.REJECTED
                && next != SessionStatus.COMPLETED && next != SessionStatus.CANCELLED) {
            throw ApiException.badRequest("That session status is not supported.");
        }

        if (next == SessionStatus.ACCEPTED || next == SessionStatus.REJECTED) {
            if (!isTutor) {
                throw ApiException.forbidden(
                        "Only the tutor can accept or decline a booking request.");
            }
            if (session.getStatus() != SessionStatus.REQUESTED) {
                throw ApiException.conflict("This request has already been handled.");
            }
        }

        if (next == SessionStatus.CANCELLED && session.getStatus() == SessionStatus.COMPLETED) {
            throw ApiException.conflict("A completed session cannot be cancelled.");
        }

        List<SessionStatus> allowed = ALLOWED_TRANSITIONS.getOrDefault(session.getStatus(), List.of());
        if (!allowed.contains(next)) {
            throw ApiException.conflict("This session cannot move from "
                    + session.getStatus().name().toLowerCase() + " to " + next.name().toLowerCase()
                    + ".");
        }

        if (next == SessionStatus.COMPLETED) {
            return handleComplete(session, isTutor);
        }

        if (next == SessionStatus.CANCELLED) {
            return handleCancel(session, actor, isTutor, reason, cancellationReason);
        }

        if (next == SessionStatus.ACCEPTED) {
            if (session.getScheduledAt() != null
                    && !session.getScheduledAt().isAfter(LocalDateTime.now(zone()))) {
                throw ApiException.conflict(
                        "This request's start time has already passed, so it can no longer be accepted.");
            }
            // Serialise accept decisions for this tutor, then make sure the slot is still free.
            tutorProfileRepository.lockById(session.getTutor().getId());
            int duration = session.getDurationMinutes() == null ? 60 : session.getDurationMinutes();
            if (sessionRepository.tutorHasOverlap(session.getTutor().getId(), session.getScheduledAt(),
                    session.getScheduledAt().plusMinutes(duration), session.getId())) {
                throw ApiException.conflict(
                        "You already have an accepted session that overlaps this time. "
                                + "Decline this request or cancel the other session first.");
            }
        }

        // ACCEPTED or REJECTED
        session.setStatus(next);
        session.setUpdatedAt(Instant.now());
        if (next == SessionStatus.REJECTED) {
            walletService.refundSessionFunds(session);
            notificationService.sessionRejected(session);
        } else {
            notificationService.sessionAccepted(session);
        }
        sessionRepository.save(session);
        return dtoMapper.toSession(session);
    }

    // ── mutual cancel ────────────────────────────────────────────────────────

    /**
     * Either party can request a mutual (no-penalty) cancellation.
     * If the other party has already requested one (within 24 h), it is
     * accepted immediately and both get a full refund.
     * A user cannot request mutual cancel twice in a row for the same session
     * (anti-abuse: they must wait for the other party to respond).
     */
    @Transactional
    public SessionResponse requestMutualCancel(String id, String cancellationReason) {
        User actor = currentUser.requireUser();
        TutoringSession session = requireParticipant(id, actor);

        if (session.getStatus() != SessionStatus.ACCEPTED
                && session.getStatus() != SessionStatus.REQUESTED) {
            throw ApiException.badRequest("Mutual cancellation is only available for active sessions.");
        }
        requireCancellable(session);

        // Anti-abuse: actor cannot be the one who already requested it
        if (actor.getId().equals(session.getMutualCancelRequestedBy())) {
            throw ApiException.conflict(
                    "You already requested a mutual cancellation. Waiting for the other party to agree.");
        }

        Instant now = Instant.now();
        boolean otherPartyRequested = session.getMutualCancelRequestedBy() != null
                && session.getMutualCancelRequestedAt() != null
                && session.getMutualCancelRequestedAt()
                        .isAfter(now.minus(MUTUAL_CANCEL_EXPIRY_HOURS, ChronoUnit.HOURS));

        if (otherPartyRequested) {
            // Both agree — full refund, no penalty
            session.setStatus(SessionStatus.CANCELLED);
            session.setCancelledBy("MUTUAL");
            session.setCancellationReason(cancellationReason != null ? cancellationReason : "MUTUAL_AGREEMENT");
            session.setNotes("Cancelled by mutual agreement — no penalty applied.");
            session.setUpdatedAt(now);
            sessionRepository.save(session);
            walletService.refundSessionFunds(session);
            notificationService.mutualCancelAgreed(session);
            return dtoMapper.toSession(session);
        }

        // Record the request and wait for the other party
        session.setMutualCancelRequestedBy(actor.getId());
        session.setMutualCancelRequestedAt(now);
        session.setUpdatedAt(now);
        sessionRepository.save(session);
        notificationService.mutualCancelRequested(session, actor.getId());
        return dtoMapper.toSession(session);
    }

    // ── disputes ─────────────────────────────────────────────────────────────

    /**
     * Either participant can dispute an accepted session once its start time
     * has passed and before it is settled, e.g. "the tutor never showed up but
     * confirmed anyway". The fee stays in escrow, automatic settlement skips
     * the session, and an admin decides who gets paid.
     */
    @Transactional
    public SessionResponse raiseDispute(String id, String reason) {
        User actor = currentUser.requireUser();
        TutoringSession session = requireParticipant(id, actor);

        if (session.getStatus() == SessionStatus.DISPUTED) {
            throw ApiException.conflict("This session is already under review.");
        }
        if (session.getStatus() != SessionStatus.ACCEPTED) {
            throw ApiException.conflict("Only an accepted session that has not been settled can be disputed.");
        }
        if (session.getScheduledAt() != null
                && session.getScheduledAt().isAfter(LocalDateTime.now(zone()))) {
            throw ApiException.badRequest(
                    "You can report a problem once the session start time has passed. "
                            + "Before then, cancel or request a mutual cancellation instead.");
        }
        String text = reason == null ? "" : reason.trim();
        if (text.length() < 10) {
            throw ApiException.badRequest("Tell us what went wrong (at least 10 characters).",
                    "reason", "Tell us what went wrong (at least 10 characters).");
        }
        if (text.length() > 1000) {
            throw ApiException.badRequest("Keep the description under 1,000 characters.",
                    "reason", "Keep the description under 1,000 characters.");
        }

        Instant now = Instant.now();
        session.setStatus(SessionStatus.DISPUTED);
        session.setDisputedBy(actor.getId());
        session.setDisputedAt(now);
        session.setDisputeReason(text);
        session.setUpdatedAt(now);
        sessionRepository.save(session);
        notificationService.sessionDisputed(session, actor.getId());
        return dtoMapper.toSession(session);
    }

    // ── messages ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<MessageResponse> listMessages(String sessionId) {
        User user = currentUser.requireUser();
        requireParticipant(sessionId, user);
        return messageRepository.findBySession_IdOrderByCreatedAtAsc(sessionId).stream()
                .map(MessageResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public ChatTicketResponse createChatTicket(String sessionId) {
        User user = currentUser.requireUser();
        requireParticipant(sessionId, user);
        return new ChatTicketResponse(jwtService.generateChatTicket(user.getId(), sessionId), 60);
    }

    @Transactional
    public MessageResponse sendMessage(String sessionId, String body) {
        User user = currentUser.requireUser();
        TutoringSession session = requireParticipant(sessionId, user);

        if (session.getStatus() == SessionStatus.CANCELLED
                || session.getStatus() == SessionStatus.REJECTED) {
            throw ApiException.conflict("This session is closed, so new messages cannot be sent.");
        }

        String text = body == null ? "" : body.trim();
        if (text.isEmpty()) {
            throw ApiException.badRequest("Write a message before sending.",
                    "body", "Write a message.");
        }
        if (text.length() > 1000) {
            throw ApiException.badRequest("Keep messages under 1,000 characters.",
                    "body", "Message is too long.");
        }

        SessionMessage message = new SessionMessage();
        message.setSession(session);
        message.setSenderId(user.getId());
        message.setSenderName(user.getFullName());
        message.setBody(text);
        message.setCreatedAt(Instant.now());
        messageRepository.save(message);

        MessageResponse response = MessageResponse.from(message);
        chatWebSocketHandler.broadcast(sessionId, response);
        return response;
    }

    // ── auto-expiry scheduler ────────────────────────────────────────────────

    /**
     * Runs every hour and resolves sessions that would otherwise strand escrow:
     * <ul>
     *   <li>unanswered {@code REQUESTED} bookings past their start time are
     *       cancelled and fully refunded;</li>
     *   <li>{@code ACCEPTED} sessions past start + 48h are settled based on who
     *       confirmed: both → completed, tutor only → tutor paid, student only →
     *       full refund and tutor penalised, neither → split no-show penalty.</li>
     * </ul>
     */
    @Scheduled(fixedDelay = 3_600_000) // every hour
    public void expireNoShowSessions() {
        LocalDateTime now = LocalDateTime.now(zone());
        LocalDateTime acceptedCutoff = LocalDateTime.ofInstant(
                Instant.now().minus(NO_SHOW_EXPIRY_HOURS, ChronoUnit.HOURS), zone());

        List<String> staleRequests = idsOf(SessionStatus.REQUESTED, now);
        List<String> unconfirmed = idsOf(SessionStatus.ACCEPTED, acceptedCutoff);

        // Each session settles in its own transaction: one conflict (for example a
        // user acting on that session right now) is retried next hour instead of
        // rolling back every other settlement in the run.
        for (String sessionId : staleRequests) {
            settleSafely(sessionId, () -> expireStaleRequest(sessionId, now));
        }
        for (String sessionId : unconfirmed) {
            settleSafely(sessionId, () -> settleUnconfirmedAccepted(sessionId, acceptedCutoff));
        }
    }

    private List<String> idsOf(SessionStatus status, LocalDateTime before) {
        List<String> ids = transactionTemplate.execute(tx -> sessionRepository
                .findByStatusAndScheduledAtBefore(status, before).stream()
                .map(TutoringSession::getId)
                .toList());
        return ids == null ? List.of() : ids;
    }

    private void settleSafely(String sessionId, Runnable work) {
        try {
            transactionTemplate.executeWithoutResult(tx -> work.run());
        } catch (RuntimeException ex) {
            log.warn("Could not auto-settle session {} this run; will retry: {}", sessionId, ex.toString());
        }
    }

    /** Runs every hour and sends a reminder email for sessions starting in the next 24–25 hours. */
    @Scheduled(fixedDelay = 3_600_000)
    @Transactional(readOnly = true)
    public void sendSessionReminders() {
        LocalDateTime windowStart = LocalDateTime.now(zone()).plusHours(24);
        LocalDateTime windowEnd   = LocalDateTime.now(zone()).plusHours(25);
        for (TutoringSession session : sessionRepository
                .findByStatusAndScheduledAtBetween(SessionStatus.ACCEPTED, windowStart, windowEnd)) {
            notificationService.sessionReminder(session);
        }
    }

    private void expireStaleRequest(String sessionId, LocalDateTime now) {
        TutoringSession session = sessionRepository.findById(sessionId).orElse(null);
        if (session == null || session.getStatus() != SessionStatus.REQUESTED
                || !session.getScheduledAt().isBefore(now)) {
            return; // changed since the scan
        }
        log.info("Expiring unanswered booking request {}", session.getId());
        session.setStatus(SessionStatus.CANCELLED);
        session.setCancelledBy("SYSTEM");
        session.setCancellationReason("REQUEST_EXPIRED");
        session.setNotes("Auto-cancelled: the tutor did not respond before the session time.");
        session.setUpdatedAt(Instant.now());
        sessionRepository.save(session);
        walletService.refundSessionFunds(session);
        notificationService.sessionCancelled(session);
    }

    private void settleUnconfirmedAccepted(String sessionId, LocalDateTime cutoff) {
        TutoringSession session = sessionRepository.findById(sessionId).orElse(null);
        if (session == null || session.getStatus() != SessionStatus.ACCEPTED
                || !session.getScheduledAt().isBefore(cutoff)) {
            return; // changed since the scan (completed, cancelled or disputed)
        }
        boolean studentConfirmed = session.getStudentConfirmedAt() != null;
        boolean tutorConfirmed = session.getTutorConfirmedAt() != null;

        if (studentConfirmed && tutorConfirmed) {
            return; // settled through the normal completion flow
        }

        if (tutorConfirmed) {
            // The tutor attended but the student never confirmed: pay the tutor.
            log.info("Settling student no-show for session {}", session.getId());
            session.setNotes("Auto-completed: tutor attended, student did not confirm.");
            session.setUpdatedAt(Instant.now());
            completeAndPayTutor(session);
            return;
        }

        if (studentConfirmed) {
            // The student attended but the tutor never confirmed: refund and penalise.
            log.info("Settling tutor no-show for session {}", session.getId());
            long fee = session.getFee() == null ? 0L : session.getFee();
            Wallet tutorWallet = walletService.getOrCreate(session.getTutor().getId());
            CancellationPolicy.Preview preview = CancellationPolicy.tutorCancel(
                    fee, session.getScheduledAt(), zone(),
                    tutorWallet.getAcceptedCancellationCount());
            session.setStatus(SessionStatus.CANCELLED);
            session.setCancelledBy("SYSTEM");
            session.setCancellationReason("TUTOR_NO_SHOW");
            session.setNotes("Auto-cancelled: tutor did not confirm attendance.");
            session.setUpdatedAt(Instant.now());
            sessionRepository.save(session);
            walletService.cancelWithPenalty(session, true, preview);
            return;
        }

        // Neither party confirmed: split the no-show penalty.
        log.info("Auto-expiring no-show session {}", session.getId());
        session.setStatus(SessionStatus.CANCELLED);
        session.setCancelledBy("SYSTEM");
        session.setCancellationReason("NO_SHOW");
        session.setNotes("Auto-cancelled: neither party confirmed within 48 hours of the session.");
        session.setUpdatedAt(Instant.now());
        sessionRepository.save(session);

        long fee = session.getFee() == null ? 0L : session.getFee();
        if (fee > 0) {
            long eachPenalty = Math.round(fee * 0.15 / 2.0);
            walletService.settleNoShow(session, eachPenalty);
        } else {
            walletService.refundSessionFunds(session);
        }
    }

    /**
     * Admin decision on a disputed session: either pay the tutor (as if both
     * had confirmed) or refund the student in full with no penalty.
     */
    @Transactional
    public SessionResponse resolveDispute(String id, String outcome, String note, User admin) {
        TutoringSession session = sessionRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("We could not find that session."));
        if (session.getStatus() != SessionStatus.DISPUTED) {
            throw ApiException.conflict("This session is not under dispute.");
        }
        String resolution = (note == null || note.isBlank()) ? null : note.trim();
        if (resolution != null && resolution.length() > 1000) {
            throw ApiException.badRequest("Keep the resolution note under 1,000 characters.");
        }
        Instant now = Instant.now();
        String normalized = outcome == null ? "" : outcome.trim().toUpperCase();
        switch (normalized) {
            case "PAY_TUTOR" -> {
                session.setDisputeResolution("Resolved by admin in the tutor's favour"
                        + (resolution == null ? "." : ": " + resolution));
                session.setUpdatedAt(now);
                completeAndPayTutor(session);
            }
            case "REFUND_STUDENT" -> {
                session.setStatus(SessionStatus.CANCELLED);
                session.setCancelledBy("ADMIN");
                session.setCancellationReason("DISPUTE_REFUND");
                session.setDisputeResolution("Resolved by admin with a full refund to the student"
                        + (resolution == null ? "." : ": " + resolution));
                session.setUpdatedAt(now);
                sessionRepository.save(session);
                walletService.refundSessionFunds(session);
                notificationService.sessionCancelled(session);
            }
            default -> throw ApiException.badRequest("Choose PAY_TUTOR or REFUND_STUDENT.",
                    "outcome", "Choose PAY_TUTOR or REFUND_STUDENT.");
        }
        log.info("Admin {} resolved dispute on session {} as {}", admin.getId(), id, normalized);
        return dtoMapper.toSession(session);
    }

    /**
     * Admin cancellation of a REQUESTED or ACCEPTED session: the student gets
     * the full escrow back and nobody is penalised. Both parties are notified.
     */
    @Transactional
    public TutoringSession adminCancel(String id, String reason) {
        TutoringSession session = sessionRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("We could not find that session."));
        if (session.getStatus() != SessionStatus.REQUESTED && session.getStatus() != SessionStatus.ACCEPTED) {
            throw ApiException.conflict("Only requested or accepted sessions can be cancelled.");
        }
        session.setStatus(SessionStatus.CANCELLED);
        session.setCancelledBy("ADMIN");
        session.setCancellationReason(reason);
        session.setMutualCancelRequestedBy(null);
        session.setMutualCancelRequestedAt(null);
        session.setUpdatedAt(Instant.now());
        sessionRepository.save(session);
        walletService.refundSessionFunds(session);
        notificationService.sessionCancelled(session);
        return session;
    }

    // ── private helpers ──────────────────────────────────────────────────────

    /** Marks the session completed, releases escrow to the tutor and updates their stats. */
    private void completeAndPayTutor(TutoringSession session) {
        session.setStatus(SessionStatus.COMPLETED);
        sessionRepository.save(session);
        walletService.releaseSessionEarnings(session);
        // Deduct any outstanding debt from the tutor's new earning
        Wallet tutorWallet = walletService.getOrCreate(session.getTutor().getId());
        walletService.deductDebtIfAny(tutorWallet, session.getId());
        TutorProfile profile = session.getTutor().getTutorProfile();
        if (profile != null) {
            profile.setSessionCount(profile.getSessionCount() + 1);
            tutorProfileRepository.save(profile);
        }
        notificationService.sessionCompleted(session);
    }

    private SessionResponse handleComplete(TutoringSession session, boolean isTutor) {
        if (session.getScheduledAt() != null
                && session.getScheduledAt().isAfter(LocalDateTime.now(zone()))) {
            throw ApiException.badRequest("You can only confirm after the scheduled session time.");
        }
        Instant alreadyConfirmed = isTutor
                ? session.getTutorConfirmedAt()
                : session.getStudentConfirmedAt();
        if (alreadyConfirmed != null) {
            throw ApiException.conflict("You have already confirmed this session.");
        }

        Instant now = Instant.now();
        if (isTutor) session.setTutorConfirmedAt(now);
        else session.setStudentConfirmedAt(now);
        session.setUpdatedAt(now);

        if (session.getStudentConfirmedAt() != null && session.getTutorConfirmedAt() != null) {
            completeAndPayTutor(session);
        } else {
            sessionRepository.save(session);
        }
        return dtoMapper.toSession(session);
    }

    private SessionResponse handleCancel(TutoringSession session, User actor, boolean isTutor,
            String reason, String cancellationReason) {
        boolean wasAccepted = session.getStatus() == SessionStatus.ACCEPTED;
        requireCancellable(session);
        Instant now = Instant.now();

        session.setStatus(SessionStatus.CANCELLED);
        session.setCancelledBy(actor.getId());
        session.setCancellationReason(cancellationReason);
        session.setUpdatedAt(now);
        if (reason != null && !reason.isBlank()) {
            session.setNotes(reason.trim());
        }
        sessionRepository.save(session);

        if (wasAccepted) {
            long fee = session.getFee() == null ? 0L : session.getFee();
            Wallet actorWallet = walletService.getOrCreate(actor.getId());
            int priorCancels = actorWallet.getAcceptedCancellationCount();
            CancellationPolicy.Preview preview = isTutor
                    ? CancellationPolicy.tutorCancel(fee, session.getScheduledAt(), zone(), priorCancels)
                    : CancellationPolicy.studentCancel(fee, session.getScheduledAt(), zone(), priorCancels);
            walletService.cancelWithPenalty(session, isTutor, preview);
        } else {
            // REQUESTED — no penalty, full refund
            walletService.refundSessionFunds(session);
        }
        notificationService.sessionCancelled(session);
        return dtoMapper.toSession(session);
    }

    /**
     * A session can only be voluntarily cancelled before it starts and before
     * either party confirms attendance. Once it has started, the only legitimate
     * outcomes are completion or the automatic no-show settlement — otherwise a
     * student could take the lesson and then "cancel" to pay only a small penalty.
     */
    private void requireCancellable(TutoringSession session) {
        if (session.getStudentConfirmedAt() != null || session.getTutorConfirmedAt() != null) {
            throw ApiException.conflict(
                    "This session has already been confirmed and can no longer be cancelled. "
                            + "Complete it or wait for automatic resolution.");
        }
        if (session.getStatus() == SessionStatus.ACCEPTED
                && session.getScheduledAt() != null
                && !session.getScheduledAt().isAfter(LocalDateTime.now(zone()))) {
            throw ApiException.conflict(
                    "This session has already started and can no longer be cancelled. "
                            + "Confirm attendance or wait for automatic resolution.");
        }
    }

    private TutoringSession requireParticipant(String id, User user) {
        TutoringSession session = sessionRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("We could not find that session."));
        boolean isParticipant = session.getStudent().getId().equals(user.getId())
                || session.getTutor().getId().equals(user.getId());
        if (!isParticipant) {
            throw ApiException.forbidden("You do not have permission to view this session.");
        }
        return session;
    }

    private ZoneId zone() {
        return ZoneId.of(properties.getTimeZone());
    }

    private String blankToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /**
     * Calculates the session fee from the tutor's hourly rate and the booked
     * duration. Rounds to the nearest 100 UGX for clean mobile-money amounts.
     */
    private long computeFee(long hourlyRate, int durationMinutes) {
        if (hourlyRate <= 0 || durationMinutes <= 0) return 0;
        long raw = Math.round((hourlyRate * (double) durationMinutes) / 60.0);
        // Round to nearest 100 UGX
        return Math.round(raw / 100.0) * 100;
    }
}
