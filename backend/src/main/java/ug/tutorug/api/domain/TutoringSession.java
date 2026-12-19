package ug.tutorug.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "sessions", indexes = {
        @Index(name = "idx_sessions_tutor_status_time", columnList = "tutor_id, status, scheduled_at"),
        @Index(name = "idx_sessions_student", columnList = "student_id"),
        @Index(name = "idx_sessions_status_time", columnList = "status, scheduled_at")
})
public class TutoringSession {

    @Id
    private String id;

    @PrePersist
    void assignId() {
        if (id == null) id = UUID.randomUUID().toString();
    }

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tutor_id", nullable = false)
    private User tutor;

    @Column(nullable = false)
    private String subject;

    /**
     * Wall-clock start of the session. Stored without a zone so the value the
     * student picked in their browser is returned unchanged (the UI slices the
     * ISO string for the date and time).
     */
    @Column(nullable = false)
    private LocalDateTime scheduledAt;

    private Integer durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SessionStatus status = SessionStatus.REQUESTED;

    @Column(length = 2000)
    private String message;

    private Long fee;

    @Column(length = 2000)
    private String notes;

    /** Who triggered the cancellation: student id or tutor id. */
    private String cancelledBy;

    /** Structured reason code chosen from the dropdown, or an admin's free-text reason. */
    @Column(length = 500)
    private String cancellationReason;

    /** User id who requested a mutual (no-penalty) cancellation. */
    private String mutualCancelRequestedBy;

    /** When the mutual-cancel request was made (expires after 24 h). */
    private Instant mutualCancelRequestedAt;

    private Instant studentConfirmedAt;

    private Instant tutorConfirmedAt;

    /** Who raised a dispute (student or tutor id), when, and why. */
    private String disputedBy;

    private Instant disputedAt;

    @Column(length = 1000)
    private String disputeReason;

    /** Admin's note when a dispute is resolved. */
    @Column(length = 1000)
    private String disputeResolution;

    /**
     * Optimistic lock: two concurrent status changes (accept vs cancel, or both
     * parties confirming at once) can no longer silently overwrite each other;
     * the loser gets a 409 and retries against fresh state.
     */
    @Version
    @Column(nullable = false)
    private long version;

    @Column(nullable = false)
    private boolean hasReview;

    private String reviewId;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public User getStudent() {
        return student;
    }

    public void setStudent(User student) {
        this.student = student;
    }

    public User getTutor() {
        return tutor;
    }

    public void setTutor(User tutor) {
        this.tutor = tutor;
    }

    public String getSubject() {
        return subject;
    }

    public void setSubject(String subject) {
        this.subject = subject;
    }

    public LocalDateTime getScheduledAt() {
        return scheduledAt;
    }

    public void setScheduledAt(LocalDateTime scheduledAt) {
        this.scheduledAt = scheduledAt;
    }

    public Integer getDurationMinutes() {
        return durationMinutes;
    }

    public void setDurationMinutes(Integer durationMinutes) {
        this.durationMinutes = durationMinutes;
    }

    public SessionStatus getStatus() {
        return status;
    }

    public void setStatus(SessionStatus status) {
        this.status = status;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public Long getFee() {
        return fee;
    }

    public void setFee(Long fee) {
        this.fee = fee;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public String getCancelledBy() {
        return cancelledBy;
    }

    public void setCancelledBy(String cancelledBy) {
        this.cancelledBy = cancelledBy;
    }

    public String getCancellationReason() {
        return cancellationReason;
    }

    public void setCancellationReason(String cancellationReason) {
        this.cancellationReason = cancellationReason;
    }

    public String getMutualCancelRequestedBy() {
        return mutualCancelRequestedBy;
    }

    public void setMutualCancelRequestedBy(String mutualCancelRequestedBy) {
        this.mutualCancelRequestedBy = mutualCancelRequestedBy;
    }

    public Instant getMutualCancelRequestedAt() {
        return mutualCancelRequestedAt;
    }

    public void setMutualCancelRequestedAt(Instant mutualCancelRequestedAt) {
        this.mutualCancelRequestedAt = mutualCancelRequestedAt;
    }

    public Instant getStudentConfirmedAt() {
        return studentConfirmedAt;
    }

    public void setStudentConfirmedAt(Instant studentConfirmedAt) {
        this.studentConfirmedAt = studentConfirmedAt;
    }

    public Instant getTutorConfirmedAt() {
        return tutorConfirmedAt;
    }

    public void setTutorConfirmedAt(Instant tutorConfirmedAt) {
        this.tutorConfirmedAt = tutorConfirmedAt;
    }

    public boolean isHasReview() {
        return hasReview;
    }

    public void setHasReview(boolean hasReview) {
        this.hasReview = hasReview;
    }

    public String getReviewId() {
        return reviewId;
    }

    public void setReviewId(String reviewId) {
        this.reviewId = reviewId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }

    public String getDisputedBy() {
        return disputedBy;
    }

    public void setDisputedBy(String disputedBy) {
        this.disputedBy = disputedBy;
    }

    public Instant getDisputedAt() {
        return disputedAt;
    }

    public void setDisputedAt(Instant disputedAt) {
        this.disputedAt = disputedAt;
    }

    public String getDisputeReason() {
        return disputeReason;
    }

    public void setDisputeReason(String disputeReason) {
        this.disputeReason = disputeReason;
    }

    public String getDisputeResolution() {
        return disputeResolution;
    }

    public void setDisputeResolution(String disputeResolution) {
        this.disputeResolution = disputeResolution;
    }

    public long getVersion() {
        return version;
    }

    public void setVersion(long version) {
        this.version = version;
    }
}
