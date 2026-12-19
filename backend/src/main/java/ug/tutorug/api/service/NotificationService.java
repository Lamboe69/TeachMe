package ug.tutorug.api.service;

import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskExecutor;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import ug.tutorug.api.config.AppProperties;
import ug.tutorug.api.domain.TutoringSession;

/**
 * Sends transactional email notifications for key session lifecycle events.
 *
 * <p>Each method composes the email immediately, on the caller's thread and
 * inside its transaction, so lazy entity fields are read safely. The message is
 * then sent on a background executor only <em>after</em> the transaction
 * commits: a rolled-back booking or top-up never produces an email, and SMTP
 * latency never blocks the HTTP request. Failures are logged, never thrown.
 *
 * <p>Mail is skipped entirely when {@code spring.mail.host} is empty (the
 * default for local development).
 */
@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private static final String FROM = "noreply@tutorug.ug";
    private static final String APP_NAME = "Tutor UG";

    private final ObjectProvider<JavaMailSender> mailSender;
    private final TaskExecutor executor;
    private final AppProperties properties;
    private final boolean mailEnabled;

    public NotificationService(
            ObjectProvider<JavaMailSender> mailSender,
            @Qualifier("applicationTaskExecutor") TaskExecutor executor,
            AppProperties properties,
            @Value("${spring.mail.host:}") String mailHost) {
        this.mailSender = mailSender;
        this.executor = executor;
        this.properties = properties;
        this.mailEnabled = mailHost != null && !mailHost.isBlank();
    }

    // ── Session lifecycle ─────────────────────────────────────────────────────

    /** Tutor receives: a student just requested a session. */
    public void sessionRequested(TutoringSession session) {
        String tutorEmail = session.getTutor().getEmail();
        String studentName = session.getStudent().getFullName();
        String subject = session.getSubject();
        String when = formatDateTime(session);

        queue(tutorEmail,
                "New booking request — " + subject,
                "Hi " + firstName(session.getTutor().getFullName()) + ",\n\n"
                + studentName + " has requested a " + subject + " session with you on " + when + ".\n\n"
                + "Log in to Tutor UG to accept or decline:\n"
                + link("/sessions") + "\n\n"
                + "— " + APP_NAME);
    }

    /** Student receives: tutor accepted their request. */
    public void sessionAccepted(TutoringSession session) {
        String studentEmail = session.getStudent().getEmail();
        String tutorName = session.getTutor().getFullName();
        String subject = session.getSubject();
        String when = formatDateTime(session);

        queue(studentEmail,
                "Your " + subject + " session is confirmed ✓",
                "Hi " + firstName(session.getStudent().getFullName()) + ",\n\n"
                + tutorName + " has confirmed your " + subject + " session on " + when + ".\n\n"
                + "You can now chat with " + firstName(tutorName) + " to prepare:\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);
    }

    /** Student receives: tutor declined their request (fee refunded). */
    public void sessionRejected(TutoringSession session) {
        String studentEmail = session.getStudent().getEmail();
        String tutorName = session.getTutor().getFullName();
        String subject = session.getSubject();

        queue(studentEmail,
                tutorName + " is not available for " + subject,
                "Hi " + firstName(session.getStudent().getFullName()) + ",\n\n"
                + "Unfortunately " + tutorName + " could not accept your " + subject
                + " request. Your session fee has been refunded to your wallet.\n\n"
                + "Find another tutor:\n"
                + link("/tutors") + "\n\n"
                + "— " + APP_NAME);
    }

    /** Both parties receive: session was cancelled. */
    public void sessionCancelled(TutoringSession session) {
        String subject = session.getSubject();
        String when = formatDateTime(session);

        // Notify the student
        queue(session.getStudent().getEmail(),
                subject + " session cancelled",
                "Hi " + firstName(session.getStudent().getFullName()) + ",\n\n"
                + "Your " + subject + " session on " + when + " has been cancelled. "
                + "Check your wallet for any applicable refund.\n\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);

        // Notify the tutor
        queue(session.getTutor().getEmail(),
                subject + " session cancelled",
                "Hi " + firstName(session.getTutor().getFullName()) + ",\n\n"
                + "The " + subject + " session on " + when + " with "
                + session.getStudent().getFullName() + " has been cancelled.\n\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);
    }

    /** Student receives: session is fully completed — prompt for a review. */
    public void sessionCompleted(TutoringSession session) {
        String studentEmail = session.getStudent().getEmail();
        String tutorName = session.getTutor().getFullName();
        String subject = session.getSubject();

        queue(studentEmail,
                "How was your " + subject + " session with " + firstName(tutorName) + "?",
                "Hi " + firstName(session.getStudent().getFullName()) + ",\n\n"
                + "Your " + subject + " session with " + tutorName + " is complete. "
                + "Leave a quick review to help other students:\n\n"
                + link("/sessions/") + session.getId() + "/feedback\n\n"
                + "— " + APP_NAME);
    }

    /** Both parties receive: session reminder 24 h before start. Called by the scheduler. */
    public void sessionReminder(TutoringSession session) {
        String subject = session.getSubject();
        String when = formatDateTime(session);

        queue(session.getStudent().getEmail(),
                "Reminder: " + subject + " session tomorrow",
                "Hi " + firstName(session.getStudent().getFullName()) + ",\n\n"
                + "Just a reminder that your " + subject + " session with "
                + session.getTutor().getFullName() + " is scheduled for " + when + ".\n\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);

        queue(session.getTutor().getEmail(),
                "Reminder: " + subject + " session tomorrow",
                "Hi " + firstName(session.getTutor().getFullName()) + ",\n\n"
                + "Just a reminder that you have a " + subject + " session with "
                + session.getStudent().getFullName() + " scheduled for " + when + ".\n\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);
    }

    /** Other party receives: the session was disputed and is under admin review. */
    public void sessionDisputed(TutoringSession session, String disputingUserId) {
        boolean byStudent = session.getStudent().getId().equals(disputingUserId);
        String otherEmail = byStudent ? session.getTutor().getEmail() : session.getStudent().getEmail();
        String otherName = byStudent ? session.getTutor().getFullName() : session.getStudent().getFullName();
        String disputerName = byStudent ? session.getStudent().getFullName() : session.getTutor().getFullName();

        queue(otherEmail,
                session.getSubject() + " session is under review",
                "Hi " + firstName(otherName) + ",\n\n"
                + disputerName + " reported a problem with your " + session.getSubject()
                + " session on " + formatDateTime(session) + ". The session fee stays safely in "
                + "escrow while the Tutor UG team reviews what happened. We will let you know "
                + "the outcome.\n\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);
    }

    /** New user welcome email. */
    public void welcome(String toEmail, String fullName, String role) {
        boolean isTutor = "TUTOR".equalsIgnoreCase(role);
        queue(toEmail,
                "Welcome to " + APP_NAME + " 🎉",
                "Hi " + firstName(fullName) + ",\n\n"
                + "Welcome to Tutor UG — Uganda's peer-to-peer learning platform!\n\n"
                + (isTutor
                    ? "As a tutor, set up your profile and availability so students can find and book you:\n"
                      + link("/tutor/profile/edit") + "\n"
                    : "Find a tutor and book your first session:\n"
                      + link("/tutors") + "\n")
                + "\nIf you have any questions, reply to this email.\n\n"
                + "— " + APP_NAME);
    }

    /** Tutor receives: a student left them a review. */
    public void reviewReceived(TutoringSession session, int rating) {
        String tutorEmail = session.getTutor().getEmail();
        String studentName = session.getStudent().getFullName();
        String subject = session.getSubject();
        String stars = "★".repeat(rating) + "☆".repeat(5 - rating);

        queue(tutorEmail,
                studentName + " reviewed your " + subject + " session",
                "Hi " + firstName(session.getTutor().getFullName()) + ",\n\n"
                + studentName + " gave you " + stars + " for your " + subject + " session.\n\n"
                + "See your reviews:\n"
                + link("/tutor/dashboard") + "\n\n"
                + "— " + APP_NAME);
    }

    /** Other party receives: someone requested a mutual (no-penalty) cancellation. */
    public void mutualCancelRequested(TutoringSession session, String requestingUserId) {
        boolean requestorIsStudent = session.getStudent().getId().equals(requestingUserId);
        String recipientEmail = requestorIsStudent
                ? session.getTutor().getEmail()
                : session.getStudent().getEmail();
        String recipientName = requestorIsStudent
                ? session.getTutor().getFullName()
                : session.getStudent().getFullName();
        String requestorName = requestorIsStudent
                ? session.getStudent().getFullName()
                : session.getTutor().getFullName();

        queue(recipientEmail,
                requestorName + " wants to cancel your " + session.getSubject() + " session",
                "Hi " + firstName(recipientName) + ",\n\n"
                + requestorName + " has requested a mutual cancellation for your "
                + session.getSubject() + " session. If you agree, both of you will receive "
                + "a full refund with no penalty.\n\n"
                + "Log in to accept or ignore the request (it expires in 24 hours):\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);
    }

    /** Both parties receive: mutual cancellation was agreed — full refund. */
    public void mutualCancelAgreed(TutoringSession session) {
        String subject = session.getSubject();
        String when = formatDateTime(session);

        queue(session.getStudent().getEmail(),
                subject + " session cancelled by mutual agreement",
                "Hi " + firstName(session.getStudent().getFullName()) + ",\n\n"
                + "Both you and " + session.getTutor().getFullName()
                + " agreed to cancel the " + subject + " session on " + when
                + ". Your full session fee has been refunded to your wallet.\n\n"
                + link("/wallet") + "\n\n"
                + "— " + APP_NAME);

        queue(session.getTutor().getEmail(),
                subject + " session cancelled by mutual agreement",
                "Hi " + firstName(session.getTutor().getFullName()) + ",\n\n"
                + "Both you and " + session.getStudent().getFullName()
                + " agreed to cancel the " + subject + " session on " + when
                + ". No penalty has been applied.\n\n"
                + link("/sessions/") + session.getId() + "\n\n"
                + "— " + APP_NAME);
    }

    /** User receives: their wallet was topped up. */
    public void walletTopUp(String toEmail, String fullName, long amount) {
        queue(toEmail,
                "Wallet topped up — " + formatUGX(amount),
                "Hi " + firstName(fullName) + ",\n\n"
                + formatUGX(amount) + " has been added to your Tutor UG wallet.\n\n"
                + link("/wallet") + "\n\n"
                + "— " + APP_NAME);
    }

    /** User receives: a withdrawal was processed. */
    public void walletWithdrawal(String toEmail, String fullName, long amount) {
        queue(toEmail,
                "Withdrawal of " + formatUGX(amount) + " sent",
                "Hi " + firstName(fullName) + ",\n\n"
                + formatUGX(amount) + " is on its way to your mobile money account. "
                + "It usually arrives within a few minutes.\n\n"
                + link("/wallet") + "\n\n"
                + "— " + APP_NAME);
    }

    /** Tutor receives: an admin reviewed their profile and asked for changes before verifying it. */
    public void tutorChangesRequested(String toEmail, String fullName, String note) {
        queue(toEmail,
                "Please update your tutor profile",
                "Hi " + firstName(fullName) + ",\n\n"
                + "Thanks for joining Tutor UG as a tutor. Our team reviewed your profile and needs a few "
                + "changes before we can verify it:\n\n"
                + note + "\n\n"
                + "Update your profile here:\n"
                + link("/tutor/profile/edit") + "\n\n"
                + "Once it is updated we will take another look.\n\n"
                + "— " + APP_NAME);
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private String link(String path) {
        return properties.getPublicUrl() + path;
    }

    /** Sends after the surrounding transaction commits (immediately if there is none). */
    private void queue(String to, String subject, String body) {
        if (!mailEnabled || to == null || to.isBlank()) return;
        Runnable task = () -> deliver(to, subject, body);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    executor.execute(task);
                }
            });
        } else {
            executor.execute(task);
        }
    }

    private void deliver(String to, String subject, String body) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(FROM);
            message.setTo(to);
            message.setSubject("[" + APP_NAME + "] " + subject);
            message.setText(body);
            JavaMailSender sender = mailSender.getIfAvailable();
            if (sender == null) return;
            sender.send(message);
        } catch (MailException | IllegalStateException ex) {
            // Never let a mail failure break the caller's transaction.
            log.warn("Could not send email to {}: {}", to, ex.getMessage());
        }
    }

    private static String firstName(String fullName) {
        if (fullName == null || fullName.isBlank()) return "there";
        int space = fullName.indexOf(' ');
        return space > 0 ? fullName.substring(0, space) : fullName;
    }

    private static String formatUGX(long amount) {
        return "UGX " + String.format("%,d", amount);
    }

    private static String formatDateTime(TutoringSession session) {
        if (session.getScheduledAt() == null) return "the scheduled time";
        return session.getScheduledAt()
                .format(DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)
                        .withLocale(Locale.ENGLISH));
    }
}
