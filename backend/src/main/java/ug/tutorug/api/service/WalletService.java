package ug.tutorug.api.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.util.CancellationPolicy;
import ug.tutorug.api.config.AppProperties;
import ug.tutorug.api.domain.Escrow;
import ug.tutorug.api.domain.EscrowStatus;
import ug.tutorug.api.domain.MobileNetwork;
import ug.tutorug.api.domain.TutoringSession;
import ug.tutorug.api.domain.User;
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

    private static final long MIN_AMOUNT = 1_000L;
    private static final long MAX_AMOUNT = 5_000_000L;

    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final WalletTransactionRepository transactionRepository;
    private final EscrowRepository escrowRepository;
    private final CurrentUser currentUser;
    private final AppProperties properties;

    public WalletService(
            UserRepository userRepository,
            WalletRepository walletRepository,
            WalletTransactionRepository transactionRepository,
            EscrowRepository escrowRepository,
            CurrentUser currentUser,
            AppProperties properties) {
        this.userRepository = userRepository;
        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.escrowRepository = escrowRepository;
        this.currentUser = currentUser;
        this.properties = properties;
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
        if (idempotencyKey != null && transactionRepository
                .existsByUser_IdAndIdempotencyKey(user.getId(), idempotencyKey)) {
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
        if (idempotencyKey != null && transactionRepository
                .existsByUser_IdAndIdempotencyKey(user.getId(), idempotencyKey)) {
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

        int feePercent = properties.getPlatformFeePercent();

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
                record(tutor, WalletTransactionType.PENALTY_DEBT, -debt,
                        tutorWallet.getAvailableBalance(),
                        "Penalty debt recorded — will be deducted from next earning",
                        session.getId());
            }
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
