package ug.tutorug.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/**
 * A user's money. {@code availableBalance} can be spent or withdrawn;
 * {@code escrowBalance} is held by TutorUG for sessions that are not finished.
 */
@Entity
@Table(name = "wallets")
public class Wallet {

    @Id
    private String id;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "id")
    private User user;

    @Column(nullable = false)
    private long availableBalance;

    @Column(nullable = false)
    private long escrowBalance;

    /** Penalty debt owed by this user (always >= 0). Deducted from next earning. */
    @Column(nullable = false)
    private long debtBalance;

    /** How many accepted sessions this user has cancelled (for first-time grace). */
    @Column(nullable = false)
    private int acceptedCancellationCount;
    @Column(nullable = false, length = 3)
    private String currency = "UGX";

    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    /**
     * Optimistic lock. Every balance mutation bumps this version, so two
     * concurrent requests that read the same wallet cannot both commit — the
     * second flush fails instead of silently double-spending.
     */
    @Version
    private long version;

    public long getVersion() {
        return version;
    }

    public void setVersion(long version) {
        this.version = version;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public long getAvailableBalance() {
        return availableBalance;
    }

    public void setAvailableBalance(long availableBalance) {
        this.availableBalance = availableBalance;
    }

    public long getEscrowBalance() {
        return escrowBalance;
    }

    public void setEscrowBalance(long escrowBalance) {
        this.escrowBalance = escrowBalance;
    }

    public long getDebtBalance() {
        return debtBalance;
    }

    public void setDebtBalance(long debtBalance) {
        this.debtBalance = Math.max(0, debtBalance);
    }

    public int getAcceptedCancellationCount() {
        return acceptedCancellationCount;
    }

    public void setAcceptedCancellationCount(int acceptedCancellationCount) {
        this.acceptedCancellationCount = acceptedCancellationCount;
    }

    public String getCurrency() {
        return currency;
    }

    public void setCurrency(String currency) {
        this.currency = currency;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
