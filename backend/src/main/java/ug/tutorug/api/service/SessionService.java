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
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.chat.ChatWebSocketHandler;
import ug.tutorug.api.config.AppProperties;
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
            SessionStatus.REJECTED, List.of());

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
            ChatWebSocketHandler chatWebSocketHandler) {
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
    @Transactional(readOnly = true)
    public CancelPreviewResponse getCancelPreview(String id) {
        User actor = currentUser.requireUser();
        TutoringSession session = requireParticipant(id, actor);

        if (session.getStatus() != SessionStatus.ACCEPTED) {
            throw ApiException.badRequest("Penalty preview is only available for accepted sessions.");
        }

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
                .filter(u -> u.getRole() == UserRole.TUTOR)
                .orElseThrow(() -> ApiException.notFound("We could not find that tutor."));

        if (tutor.getId().equals(student.getId())) {
            throw ApiException.badRequest("You cannot book a session with yourself.");
        }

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

        TutoringSession session = new TutoringSession();
        session.setStudent(student);
        session.setTutor(tutor);
        session.setSubject(request.subject().trim());
        session.setScheduledAt(scheduled);
        session.setDurationMinutes(request.durationMinutes());
        session.setStatus(SessionStatus.REQUESTED);
        session.setMessage(blankToNull(request.message()));
        session.setFee(profile.getHourlyRate());
        session.setCreatedAt(Instant.now());
        session.setUpdatedAt(Instant.now());
        sessionRepository.save(session);

        walletService.holdSessionFunds(session);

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

        // ACCEPTED or REJECTED
        session.setStatus(next);
        session.setUpdatedAt(Instant.now());
        if (next == SessionStatus.REJECTED) {
            walletService.refundSessionFunds(session);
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
            return dtoMapper.toSession(session);
        }

        // Record the request and wait for the other party
        session.setMutualCancelRequestedBy(actor.getId());
        session.setMutualCancelRequestedAt(now);
        session.setUpdatedAt(now);
        sessionRepository.save(session);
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
     * Runs every hour. Any ACCEPTED session whose scheduled time was more than
     * 48 hours ago with no confirmation from either party is auto-cancelled.
     * Both parties are penalised at the CLOSE tier (no-show = worst tier).
     * The penalty is split 50/50 between them and kept by the platform.
     */
    @Scheduled(fixedDelay = 3_600_000) // every hour
    @Transactional
    public void expireNoShowSessions() {
        Instant cutoff = Instant.now().minus(NO_SHOW_EXPIRY_HOURS, ChronoUnit.HOURS);
        List<TutoringSession> expired = sessionRepository
                .findByStatusAndScheduledAtBefore(SessionStatus.ACCEPTED,
                        LocalDateTime.ofInstant(cutoff, zone()));

        for (TutoringSession session : expired) {
            if (session.getStudentConfirmedAt() != null || session.getTutorConfirmedAt() != null) {
                continue; // at least one party confirmed — don't auto-expire
            }
            log.info("Auto-expiring no-show session {}", session.getId());
            session.setStatus(SessionStatus.CANCELLED);
            session.setCancelledBy("SYSTEM");
            session.setCancellationReason("NO_SHOW");
            session.setNotes("Auto-cancelled: neither party confirmed within 48 hours of the session.");
            session.setUpdatedAt(Instant.now());
            sessionRepository.save(session);

            // No-show: charge both parties the CLOSE-tier rate, split from escrow
            long fee = session.getFee() == null ? 0L : session.getFee();
            if (fee > 0) {
                long eachPenalty = Math.round(fee * 0.15 / 2.0);
                applyNoShowPenalty(session, eachPenalty);
            } else {
                walletService.refundSessionFunds(session);
            }
        }
    }

    // ── private helpers ──────────────────────────────────────────────────────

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
            session.setStatus(SessionStatus.COMPLETED);
            sessionRepository.save(session);
            walletService.releaseSessionEarnings(session);
            // Deduct any outstanding debt from the tutor's new earning
            Wallet tutorWallet = walletService.getOrCreate(session.getTutor().getId());
            walletService.deductDebtIfAny(tutorWallet, session.getId());
        } else {
            sessionRepository.save(session);
        }
        return dtoMapper.toSession(session);
    }

    private SessionResponse handleCancel(TutoringSession session, User actor, boolean isTutor,
            String reason, String cancellationReason) {
        boolean wasAccepted = session.getStatus() == SessionStatus.ACCEPTED;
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

        return dtoMapper.toSession(session);
    }

    private void applyNoShowPenalty(TutoringSession session, long eachPenalty) {
        // Simplified: refund both minus the no-show penalty (kept by platform via escrow)
        // We reuse cancelWithPenalty with a synthetic preview that splits the penalty evenly
        long fee = session.getFee() == null ? 0L : session.getFee();
        CancellationPolicy.Preview preview = new CancellationPolicy.Preview(
                fee, eachPenalty * 2, fee - eachPenalty * 2, 0, eachPenalty * 2, 0, false, "CLOSE");
        walletService.cancelWithPenalty(session, false, preview);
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
}
