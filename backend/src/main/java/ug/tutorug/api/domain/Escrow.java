package ug.tutorug.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/**
 * The money TutorUG holds for a booked session. One row per session, keyed by
 * the session id.
 */
@Entity
@Table(name = "escrows")
public class Escrow {

    @Id
    private String sessionId;

    @Column(nullable = false)
    private String studentId;

    @Column(nullable = false)
    private String tutorId;

    @Column(nullable = false)
    private long amount;

    /** Platform fee percent captured when the funds were held (snapshot). */
    @Column(nullable = false)
    private int platformFeePercent;

    /** Tutor payout captured when the funds were held (snapshot of {@code amount} minus fee). */
    @Column(nullable = false)
    private long tutorNet;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EscrowStatus status = EscrowStatus.HELD;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    /**
     * Optimistic lock. Release, refund and cancel all transition the escrow
     * from {@code HELD}; this prevents two concurrent settlements from paying
     * the same session out twice.
     */
    @Version
    private long version;

    public long getPlatformFeePercent() {
        return platformFeePercent;
    }

    public void setPlatformFeePercent(int platformFeePercent) {
        this.platformFeePercent = platformFeePercent;
    }

    public long getTutorNet() {
        return tutorNet;
    }

    public void setTutorNet(long tutorNet) {
        this.tutorNet = tutorNet;
    }

    public long getVersion() {
        return version;
    }

    public void setVersion(long version) {
        this.version = version;
    }

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    public String getStudentId() {
        return studentId;
    }

    public void setStudentId(String studentId) {
        this.studentId = studentId;
    }

    public String getTutorId() {
        return tutorId;
    }

    public void setTutorId(String tutorId) {
        this.tutorId = tutorId;
    }

    public long getAmount() {
        return amount;
    }

    public void setAmount(long amount) {
        this.amount = amount;
    }

    public EscrowStatus getStatus() {
        return status;
    }

    public void setStatus(EscrowStatus status) {
        this.status = status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
