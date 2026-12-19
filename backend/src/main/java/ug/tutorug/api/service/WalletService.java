package ug.tutorug.api.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.util.CancellationPolicy;
import ug.tutorug.api.config.AppProperties;
import ug.tutorug.api.domain.Escrow;
import ug.tutorug.api.domain.EscrowStatus;
import ug.tutorug.api.domain.MobileNetwork;
import ug.tutorug.api.domain.TutoringSession;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.domain.Wallet;
import ug.tutorug.api.domain.WalletTransaction;
import ug.tutorug.api.domain.WalletTransactionType;
import ug.tutorug.api.dto.request.MobileMoneyRequest;
import ug.tutorug.api.dto.response.TransactionResponse;
import ug.tutorug.api.dto.response.WalletResponse;
import ug.tutorug.api.error.ApiException;
import ug.tutorug.api.repository.EscrowRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.repository.WalletRepository;
import ug.tutorug.api.repository.WalletTransactionRepository;
import ug.tutorug.api.security.CurrentUser;

/**
 * Wallet balances, mobile money transfers, and the escrow lifecycle that moves
 * a session fee between the student, TutorUG and the tutor.
 */
@Service
public class WalletService {

    /**
     * Fixed id of the system account that receives TutorUG's fees and penalty
     * shares. It is a ledger account, not a person: it cannot sign in and is
     * hidden from user lists. Admins withdraw platform revenue from it.
     */
    public static final String PLATFORM_ACCOUNT_ID = "platform";
    private static final String PLATFORM_ACCOUNT_EMAIL = "platform@tutorug.invalid";

    private static final long MIN_AMOUNT = 1_000L;
    private static final long MAX_AMOUNT = 5_000_000L;

    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final WalletTransactionRepository transactionRepository;
    private final EscrowRepository escrowRepository;
    private final CurrentUser currentUser;
    private final AppProperties properties;
    private final NotificationService notificationService;
    private final PlatformSettingsService settingsService;

    public WalletService(
            UserRepository userRepository,
            WalletRepository walletRepository,
            WalletTransactionRepository transactionRepository,
            EscrowRepository escrowRepository,
            CurrentUser currentUser,
            AppProperties properties,
            NotificationService notificationService,
            PlatformSettingsService settingsService) {
        this.settingsService = settingsService;
        this.userRepository = userRepository;
        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.escrowRepository = escrowRepository;
        this.currentUser = currentUser;
        this.properties = properties;
        this.notificationService = notificationService;
    }

    @Transactional
    public Wallet getOrCreate(String userId) {
        return walletRepository.findById(userId).orElseGet(() -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> ApiException.unauthorized(
                            "Your session has expired. Please sign in again."));
            Wallet wallet = new Wallet();
            wallet.setUser(user);
            wallet.setAvailableBalance(0);
            wallet.setEscrowBalance(0);
            wallet.setCurrency("UGX");
            wallet.setUpdatedAt(Instant.now());
            return walletRepository.save(wallet);
        });
    }

    /** Creates the platform ledger account at startup so it never races at runtime. */
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void ensurePlatformAccount() {
        platformWallet();
    }

    /** The platform's wallet, creating the system account on first use. */
    @Transactional
    public Wallet platformWallet() {
        if (!userRepository.existsById(PLATFORM_ACCOUNT_ID)) {
            User platform = new User();
            platform.setId(PLATFORM_ACCOUNT_ID);
            platform.setFullName("Tutor UG Platform");
            platform.setEmail(PLATFORM_ACCOUNT_EMAIL);
            // Not a BCrypt hash, so no password can ever match; login also rejects this id.
            platform.setPasswordHash("!disabled");
            platform.setRole(UserRole.ADMIN);
            userRepository.save(platform);
        }
        return getOrCreate(PLATFORM_ACCOUNT_ID);
    }

    /** Credits TutorUG's share of a session (fee or penalty) to the platform ledger. */
    private void creditPlatform(long amount, String description, String sessionId) {
        if (amount <= 0) return;
        platformWallet();
        walletRepository.creditAvailable(PLATFORM_ACCOUNT_ID, amount, Instant.now());
        long balanceAfter = walletRepository.availableBalanceOf(PLATFORM_ACCOUNT_ID).orElse(0L);
        record(userRepository.getReferenceById(PLATFORM_ACCOUNT_ID), WalletTransactionType.PLATFORM_FEE,
                amount, balanceAfter, description, sessionId);
    }

    /** Current platform balance, read straight from the database. */
    @Transactional(readOnly = true)
    public long platformBalance() {
        return walletRepository.availableBalanceOf(PLATFORM_ACCOUNT_ID).orElse(0L);
    }

    /**
     * Pays platform revenue out to mobile money. Same simulated-provider gate as
     * user withdrawals, and recorded on the platform ledger. The platform wallet
     * row is locked so concurrent payouts cannot overdraw it.
     */
    @Transactional
    public WalletResponse withdrawPlatformFunds(long amount, String phone, User admin) {
        if (!properties.getWallet().isAllowSimulatedTopUp()) {
            throw new ApiException(403,
                    "Platform payouts are not available until the mobile-money provider is integrated.",
                    java.util.Map.of());
        }
        long validated = validateAmount((double) amount);
        String cleanedPhone = validatePhone(phone);
        platformWallet();
        Wallet platform = walletRepository.lockById(PLATFORM_ACCOUNT_ID).orElseThrow();
        if (validated > platform.getAvailableBalance()) {
            throw ApiException.badRequest("Amount exceeds the available platform balance.",
                    "amount", "Amount exceeds the available platform balance.");
        }
        platform.setAvailableBalance(platform.getAvailableBalance() - validated);
        platform.setUpdatedAt(Instant.now());
        walletRepository.save(platform);
        record(userRepository.getReferenceById(PLATFORM_ACCOUNT_ID), WalletTransactionType.WITHDRAWAL,
                -validated, platform.getAvailableBalance(),
                "Platform payout to " + cleanedPhone + " by " + admin.getEmail(), null);
        return WalletResponse.from(platform);
    }

    /**
     * Admin balance correction, posted as two balancing ADJUSTMENT legs so the
     * books still sum: a credit to the user is a debit from the platform
     * account and vice versa. Both wallet rows are locked (in a fixed order to
     * avoid deadlocks) so concurrent movements cannot overdraw either side.
     *
     * @param amount signed: positive credits the user, negative debits them
     */
    @Transactional
    public Wallet adminAdjust(User user, long amount, String reason) {
        if (amount == 0) {
            throw ApiException.badRequest("Enter an amount other than zero.",
                    "amount", "Enter an amount other than zero.");
        }
        if (PLATFORM_ACCOUNT_ID.equals(user.getId())) {
            throw ApiException.badRequest("The platform account cannot be adjusted directly.");
        }
        if (!walletRepository.existsById(PLATFORM_ACCOUNT_ID)) platformWallet();
        if (!walletRepository.existsById(user.getId())) getOrCreate(user.getId());

        Wallet userWallet;
        Wallet platform;
        if (user.getId().compareTo(PLATFORM_ACCOUNT_ID) < 0) {
            userWallet = walletRepository.lockById(user.getId()).orElseThrow();
            platform = walletRepository.lockById(PLATFORM_ACCOUNT_ID).orElseThrow();
        } else {
            platform = walletRepository.lockById(PLATFORM_ACCOUNT_ID).orElseThrow();
            userWallet = walletRepository.lockById(user.getId()).orElseThrow();
        }

        long magnitude = Math.abs(amount);
        if (amount > 0 && platform.getAvailableBalance() < magnitude) {
            throw ApiException.badRequest("Platform balance is too low for this credit.",
                    "amount", "Platform balance is too low for this credit.");
        }
        if (amount < 0 && userWallet.getAvailableBalance() < magnitude) {
            throw ApiException.badRequest("The user's available balance is too low for this debit.",
                    "amount", "The user's available balance is too low for this debit.");
        }

        Instant now = Instant.now();
        userWallet.setAvailableBalance(userWallet.getAvailableBalance() + amount);
        userWallet.setUpdatedAt(now);
        platform.setAvailableBalance(platform.getAvailableBalance() - amount);
        platform.setUpdatedAt(now);
        walletRepository.save(userWallet);
        walletRepository.save(platform);

        String description = "Adjustment: " + reason;
        if (description.length() > 255) description = description.substring(0, 254) + "…";
        record(user, WalletTransactionType.ADJUSTMENT, amount, userWallet.getAvailableBalance(),
                description, null);
        record(userRepository.getReferenceById(PLATFORM_ACCOUNT_ID), WalletTransactionType.ADJUSTMENT,
                -amount, platform.getAvailableBalance(), description, null);
        return userWallet;
    }

    @Transactional
    public WalletResponse getWallet() {
        User user = currentUser.requireUser();
        return WalletResponse.from(getOrCreate(user.getId()));
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> listTransactions() {
        User user = currentUser.requireUser();
        return transactionRepository.findByUser_IdOrderByCreatedAtDesc(user.getId()).stream()
                .map(TransactionResponse::from)
                .toList();
    }

    @Transactional
    public WalletResponse topUp(MobileMoneyRequest request) {
        if (!properties.getWallet().isAllowSimulatedTopUp()) {
            throw new ApiException(403,
                    "Mobile-money top-ups are not available yet. Your wallet will be credited "
                            + "once the payment provider confirms the transfer.",
                    java.util.Map.of());
        }

        User user = currentUser.requireUser();
        long amount = validateAmount(request.amount());
        String phone = validatePhone(request.phone());
        MobileNetwork network = normalizeNetwork(request.network());
        String idempotencyKey = normalizeReference(request.reference());

        Wallet wallet = getOrCreate(user.getId());
        if (isReplay(user.getId(), idempotencyKey, WalletTransactionType.TOP_UP, amount)) {
            // Replayed request: report the current balance without crediting twice.
            return WalletResponse.from(wallet);
        }

        wallet.setAvailableBalance(wallet.getAvailableBalance() + amount);
        wallet.setUpdatedAt(Instant.now());
        walletRepository.save(wallet);

        WalletTransaction transaction = record(user, WalletTransactionType.TOP_UP, amount,
                wallet.getAvailableBalance(), "Top-up via " + label(network) + " · " + phone, null);
        if (idempotencyKey != null) {
            transaction.setIdempotencyKey(idempotencyKey);
            transactionRepository.save(transaction);
        }

        // Recover any outstanding penalty debt before the user can spend this money.
        deductDebtIfAny(wallet, null);
        notificationService.walletTopUp(user.getEmail(), user.getFullName(), amount);
        return WalletResponse.from(wallet);
    }

    @Transactional
    public WalletResponse withdraw(MobileMoneyRequest request) {
        if (!properties.getWallet().isAllowSimulatedTopUp()) {
            throw new ApiException(403,
                    "Withdrawals are not available yet. Your earnings will be paid out once the "
                            + "payment provider integration is live.",
                    java.util.Map.of());
        }

        User user = currentUser.requireUser();
        long amount = validateAmount(request.amount());
        String phone = validatePhone(request.phone());
        MobileNetwork network = normalizeNetwork(request.network());
        String idempotencyKey = normalizeReference(request.reference());

        Wallet wallet = getOrCreate(user.getId());
        if (isReplay(user.getId(), idempotencyKey, WalletTransactionType.WITHDRAWAL, -amount)) {
            return WalletResponse.from(wallet);
        }
        if (amount > wallet.getAvailableBalance()) {
            throw new ApiException(400, "You cannot withdraw more than your available balance.",
                    java.util.Map.of("amount", "Amount exceeds your available balance."));
        }

        wallet.setAvailableBalance(wallet.getAvailableBalance() - amount);
        wallet.setUpdatedAt(Instant.now());
        walletRepository.save(wallet);

        WalletTransaction transaction = record(user, WalletTransactionType.WITHDRAWAL, -amount,
                wallet.getAvailableBalance(), "Withdrawal to " + label(network) + " · " + phone,
                null);
        if (idempotencyKey != null) {
            transaction.setIdempotencyKey(idempotencyKey);
            transactionRepository.save(transaction);
        }
        notificationService.walletWithdrawal(user.getEmail(), user.getFullName(), amount);
        return WalletResponse.from(wallet);
    }

    /**
     * Moves a session fee from the student's available balance into escrow.
     *
     * <p>The gross fee is held once, on the student's side only. The tutor's
     * payout and the platform fee are snapshotted on the escrow row so later
     * config changes cannot create or destroy money at settlement time.
     */
    @Transactional
    public void holdSessionFunds(TutoringSession session) {
        long amount = session.getFee() == null ? 0L : session.getFee();
        if (amount <= 0) return;

        Escrow existing = escrowRepository.findById(session.getId()).orElse(null);
        if (existing != null && existing.getStatus() == EscrowStatus.HELD) return;
        if (existing != null && existing.getStatus() == EscrowStatus.RELEASED) return;

        Wallet studentWallet = getOrCreate(session.getStudent().getId());
        if (studentWallet.getAvailableBalance() < amount) {
            throw new ApiException(400,
                    "Your wallet balance is too low for this session. Top up your wallet and try again.",
                    java.util.Map.of("wallet", "Top up your wallet to book this session."));
        }

        // Runtime setting (admin-editable), snapshotted on the escrow below.
        int feePercent = settingsService.platformFeePercent();

        studentWallet.setAvailableBalance(studentWallet.getAvailableBalance() - amount);
        studentWallet.setEscrowBalance(studentWallet.getEscrowBalance() + amount);
        studentWallet.setUpdatedAt(Instant.now());
        walletRepository.save(studentWallet);

        Escrow escrow = existing != null ? existing : new Escrow();
        escrow.setSessionId(session.getId());
        escrow.setStudentId(session.getStudent().getId());
        escrow.setTutorId(session.getTutor().getId());
        escrow.setAmount(amount);
        escrow.setPlatformFeePercent(feePercent);
        escrow.setTutorNet(netOf(amount, feePercent));
        escrow.setStatus(EscrowStatus.HELD);
        escrow.setCreatedAt(Instant.now());
        escrowRepository.save(escrow);

        record(session.getStudent(), WalletTransactionType.SESSION_PAYMENT, -amount,
                studentWallet.getAvailableBalance(),
                "Session with " + session.getTutor().getFullName() + " held in escrow",
                session.getId());
    }

    /** Releases held funds to the tutor, minus the platform fee locked in at booking. */
    @Transactional
    public void releaseSessionEarnings(TutoringSession session) {
        Escrow escrow = escrowRepository.findById(session.getId()).orElse(null);
        if (escrow == null || escrow.getStatus() != EscrowStatus.HELD) return;

        long tutorNet = escrow.getTutorNet();

        Wallet studentWallet = getOrCreate(escrow.getStudentId());
        studentWallet.setEscrowBalance(studentWallet.getEscrowBalance() - escrow.getAmount());
        studentWallet.setUpdatedAt(Instant.now());
        walletRepository.save(studentWallet);

        Wallet tutorWallet = getOrCreate(escrow.getTutorId());
        tutorWallet.setAvailableBalance(tutorWallet.getAvailableBalance() + tutorNet);
        tutorWallet.setUpdatedAt(Instant.now());
        walletRepository.save(tutorWallet);

        escrow.setStatus(EscrowStatus.RELEASED);
        escrowRepository.save(escrow);

        User tutor = userRepository.findById(escrow.getTutorId()).orElseThrow();
        record(tutor, WalletTransactionType.SESSION_EARNING, tutorNet,
                tutorWallet.getAvailableBalance(),
                session.getSubject() + " session earnings after " + escrow.getPlatformFeePercent()
                        + "% TutorUG fee",
                session.getId());

        creditPlatform(escrow.getAmount() - tutorNet,
                escrow.getPlatformFeePercent() + "% fee · " + session.getSubject() + " session",
                session.getId());
    }

    /** Returns held funds to the student when a request is declined or cancelled (no penalty). */
    @Transactional
    public void refundSessionFunds(TutoringSession session) {
        Escrow escrow = escrowRepository.findById(session.getId()).orElse(null);
        if (escrow == null || escrow.getStatus() != EscrowStatus.HELD) return;

        Wallet studentWallet = getOrCreate(escrow.getStudentId());
        studentWallet.setEscrowBalance(studentWallet.getEscrowBalance() - escrow.getAmount());
        studentWallet.setAvailableBalance(studentWallet.getAvailableBalance() + escrow.getAmount());
        studentWallet.setUpdatedAt(Instant.now());
        walletRepository.save(studentWallet);

        escrow.setStatus(EscrowStatus.REFUNDED);
        escrowRepository.save(escrow);

        User student = userRepository.findById(escrow.getStudentId()).orElseThrow();
        record(student, WalletTransactionType.REFUND, escrow.getAmount(),
                studentWallet.getAvailableBalance(),
                "Refund for " + session.getSubject() + " session · " + session.getTutor().getFullName(),
                session.getId());
    }

    /**
     * Settles a session where neither party confirmed attendance (a no-show).
     * The student is refunded the fee minus their share of the penalty; the
     * tutor forfeits their expected earnings (their share) and is not credited.
     * This must never count against the student's first-time cancellation grace.
     */
    @Transactional
    public void settleNoShow(TutoringSession session, long studentPenalty) {
        Escrow escrow = escrowRepository.findById(session.getId()).orElse(null);
        if (escrow == null || escrow.getStatus() != EscrowStatus.HELD) return;

        long amount = escrow.getAmount();
        long penalty = Math.max(0, Math.min(studentPenalty, amount));
        long refund = amount - penalty;

        Wallet studentWallet = getOrCreate(escrow.getStudentId());
        studentWallet.setEscrowBalance(studentWallet.getEscrowBalance() - amount);
        studentWallet.setAvailableBalance(studentWallet.getAvailableBalance() + refund);
        studentWallet.setUpdatedAt(Instant.now());
        walletRepository.save(studentWallet);

        escrow.setStatus(EscrowStatus.REFUNDED);
        escrowRepository.save(escrow);

        User student = userRepository.findById(escrow.getStudentId()).orElseThrow();
        record(student, WalletTransactionType.REFUND, refund,
                studentWallet.getAvailableBalance(),
                "No-show settlement: refund after a UGX " + penalty + " penalty · "
                        + session.getSubject(),
                session.getId());

        creditPlatform(penalty, "No-show penalty · " + session.getSubject() + " session",
                session.getId());
    }

    /**
     * Cancels an ACCEPTED session with the appropriate penalty applied.
     *
     * <p>Student cancels: student loses a percentage (time-tiered, first-time grace),
     * tutor gets compensation, platform keeps the rest.
     *
     * <p>Tutor cancels: student gets full refund, tutor is debited a penalty from
     * their own wallet. If the tutor's balance is insufficient the shortfall is
     * recorded as a debt and deducted from future earnings.
     */
    @Transactional
    public void cancelWithPenalty(TutoringSession session, boolean cancelledByTutor,
            CancellationPolicy.Preview preview) {
        Escrow escrow = escrowRepository.findById(session.getId()).orElse(null);
        if (escrow == null || escrow.getStatus() != EscrowStatus.HELD) return;

        Wallet studentWallet = getOrCreate(escrow.getStudentId());
        Wallet tutorWallet   = getOrCreate(escrow.getTutorId());
        Instant now          = Instant.now();

        // Release the gross fee from the student's escrow (held once, gross).
        studentWallet.setEscrowBalance(studentWallet.getEscrowBalance() - escrow.getAmount());

        if (cancelledByTutor) {
            // Student gets full refund
            studentWallet.setAvailableBalance(studentWallet.getAvailableBalance() + escrow.getAmount());
            studentWallet.setUpdatedAt(now);
            walletRepository.save(studentWallet);

            // Tutor pays penalty from own wallet; shortfall becomes debt
            long penalty  = preview.tutorDebitAmount();
            long canPay   = Math.min(penalty, tutorWallet.getAvailableBalance());
            long debt     = penalty - canPay;
            tutorWallet.setAvailableBalance(tutorWallet.getAvailableBalance() - canPay);
            tutorWallet.setDebtBalance(tutorWallet.getDebtBalance() + debt);
            tutorWallet.setAcceptedCancellationCount(tutorWallet.getAcceptedCancellationCount() + 1);
            tutorWallet.setUpdatedAt(now);
            walletRepository.save(tutorWallet);

            User student = userRepository.findById(escrow.getStudentId()).orElseThrow();
            User tutor   = userRepository.findById(escrow.getTutorId()).orElseThrow();
            record(student, WalletTransactionType.REFUND, escrow.getAmount(),
                    studentWallet.getAvailableBalance(),
                    "Full refund — tutor cancelled " + session.getSubject() + " session",
                    session.getId());
            if (canPay > 0) {
                record(tutor, WalletTransactionType.CANCELLATION_PENALTY, -canPay,
                        tutorWallet.getAvailableBalance(),
                        "Cancellation penalty for " + session.getSubject() + " session"
                                + (preview.isFirstTimeGrace() ? " (first-time 50% grace applied)" : ""),
                        session.getId());
            }
            if (debt > 0) {
                // Memo row: no money moved yet, so the amount is 0 and the
                // ledger still sums to the balance. The debt is collected (and
                // recorded with its real amount) by deductDebtIfAny later.
                record(tutor, WalletTransactionType.PENALTY_DEBT, 0,
                        tutorWallet.getAvailableBalance(),
                        "UGX " + String.format("%,d", debt)
                                + " penalty recorded as debt — it will be deducted from your next earning",
                        session.getId());
            }
            creditPlatform(canPay, "Tutor cancellation penalty · " + session.getSubject() + " session",
                    session.getId());
        } else {
            // Student cancelled — partial refund
            long refund      = preview.refundToStudent();
            long toTutor     = preview.compensationToTutor();

            studentWallet.setAvailableBalance(studentWallet.getAvailableBalance() + refund);
            studentWallet.setAcceptedCancellationCount(studentWallet.getAcceptedCancellationCount() + 1);
            studentWallet.setUpdatedAt(now);
            walletRepository.save(studentWallet);

            tutorWallet.setAvailableBalance(tutorWallet.getAvailableBalance() + toTutor);
            tutorWallet.setUpdatedAt(now);
            walletRepository.save(tutorWallet);

            User student = userRepository.findById(escrow.getStudentId()).orElseThrow();
            User tutor   = userRepository.findById(escrow.getTutorId()).orElseThrow();
            String graceSuffix = preview.isFirstTimeGrace() ? " (first-time 50% grace applied)" : "";
            // Record one net refund row so the ledger sums to the real balance change.
            record(student, WalletTransactionType.REFUND, refund,
                    studentWallet.getAvailableBalance(),
                    "Partial refund after a " + preview.penaltyAmount() + " UGX cancellation penalty "
                            + preview.tier() + " tier" + graceSuffix + " · " + session.getSubject(),
                    session.getId());
            if (toTutor > 0) {
                record(tutor, WalletTransactionType.CANCELLATION_COMPENSATION, toTutor,
                        tutorWallet.getAvailableBalance(),
                        "Compensation for student cancellation · " + session.getSubject(),
                        session.getId());
            }
            creditPlatform(escrow.getAmount() - refund - toTutor,
                    "Student cancellation penalty share · " + session.getSubject() + " session",
                    session.getId());
        }

        // Deduct any existing debt from this earning (tutor side)
        if (!cancelledByTutor) {
            deductDebtIfAny(tutorWallet, session.getId());
        }

        escrow.setStatus(EscrowStatus.REFUNDED);
        escrowRepository.save(escrow);
    }

    /** If the wallet has a recorded debt, deduct as much as the available balance allows. */
    @Transactional
    public void deductDebtIfAny(Wallet wallet, String sessionId) {
        if (wallet.getDebtBalance() <= 0) return;
        long deduct = Math.min(wallet.getDebtBalance(), wallet.getAvailableBalance());
        if (deduct <= 0) return;
        wallet.setAvailableBalance(wallet.getAvailableBalance() - deduct);
        wallet.setDebtBalance(wallet.getDebtBalance() - deduct);
        wallet.setUpdatedAt(Instant.now());
        walletRepository.save(wallet);
        User user = userRepository.findById(wallet.getId()).orElse(null);
        if (user != null) {
            record(user, WalletTransactionType.CANCELLATION_PENALTY, -deduct,
                    wallet.getAvailableBalance(),
                    "Penalty debt recovered from earnings", sessionId);
        }
        creditPlatform(deduct, "Recovered tutor penalty debt", sessionId);
    }

    /**
     * True when this idempotency key was already used for the same operation and
     * amount. Reusing a key for a different operation or amount is a client bug
     * and is refused rather than silently ignored.
     */
    private boolean isReplay(String userId, String key, WalletTransactionType type, long signedAmount) {
        if (key == null) return false;
        return transactionRepository.findByUser_IdAndIdempotencyKey(userId, key)
                .map(existing -> {
                    if (existing.getType() != type || existing.getAmount() != signedAmount) {
                        throw ApiException.conflict(
                                "This request reference was already used for a different transfer. "
                                        + "Refresh the page and try again.");
                    }
                    return true;
                })
                .orElse(false);
    }

    private long netOf(long amount, int feePercent) {
        long fee = Math.round((amount * feePercent) / 100.0);
        return Math.max(0, amount - fee);
    }

    private String normalizeReference(String reference) {
        if (reference == null) return null;
        String trimmed = reference.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private WalletTransaction record(
            User user,
            WalletTransactionType type,
            long amount,
            long balanceAfter,
            String description,
            String sessionId) {
        WalletTransaction transaction = new WalletTransaction();
        transaction.setUser(user);
        transaction.setType(type);
        transaction.setAmount(amount);
        transaction.setBalanceAfter(balanceAfter);
        transaction.setSessionId(sessionId);
        transaction.setDescription(description);
        transaction.setReference("REF-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        transaction.setCreatedAt(Instant.now());
        return transactionRepository.save(transaction);
    }

    private long validateAmount(Double rawAmount) {
        long rounded = Math.round(rawAmount == null ? 0 : rawAmount);
        if (rounded < MIN_AMOUNT) {
            throw new ApiException(400, "Enter an amount of at least UGX 1,000.",
                    java.util.Map.of("amount", "Enter an amount of at least UGX 1,000."));
        }
        if (rounded > MAX_AMOUNT) {
            throw new ApiException(400,
                    "Mobile money transfers are limited to UGX 5,000,000 at a time.",
                    java.util.Map.of("amount", "Maximum UGX 5,000,000 per transfer."));
        }
        return rounded;
    }

    private String validatePhone(String phone) {
        String cleaned = phone == null ? "" : phone.replaceAll("[\\s-]", "");
        if (!cleaned.matches("^\\+?[0-9]{9,15}$")) {
            throw new ApiException(400,
                    "Enter a valid mobile money number, e.g. +256 772 445 019.",
                    java.util.Map.of("phone", "Enter a valid mobile money number."));
        }
        return cleaned;
    }

    private MobileNetwork normalizeNetwork(MobileNetwork network) {
        return network == MobileNetwork.AIRTEL ? MobileNetwork.AIRTEL : MobileNetwork.MTN;
    }

    private String label(MobileNetwork network) {
        return network == MobileNetwork.AIRTEL ? "Airtel Money" : "MTN MoMo";
    }
}
