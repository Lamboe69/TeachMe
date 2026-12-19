package ug.tutorug.api.repository;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.Wallet;

public interface WalletRepository extends JpaRepository<Wallet, String> {

    /**
     * Atomic credit used for the platform account, which every settlement
     * touches. A row-level UPDATE serialises concurrent credits instead of
     * failing them with optimistic-lock conflicts.
     */
    @Modifying(flushAutomatically = true)
    @Query("""
            update Wallet w set w.availableBalance = w.availableBalance + :amount, w.updatedAt = :now
            where w.id = :id
            """)
    int creditAvailable(@Param("id") String id, @Param("amount") long amount, @Param("now") Instant now);

    @Query("select w.availableBalance from Wallet w where w.id = :id")
    Optional<Long> availableBalanceOf(@Param("id") String id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Wallet w where w.id = :id")
    Optional<Wallet> lockById(@Param("id") String id);
}
