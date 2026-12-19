package ug.tutorug.api.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.WalletTransaction;
import ug.tutorug.api.domain.WalletTransactionType;

public interface WalletTransactionRepository extends JpaRepository<WalletTransaction, String> {

    List<WalletTransaction> findByUser_IdOrderByCreatedAtDesc(String userId);

    List<WalletTransaction> findBySessionId(String sessionId);

    boolean existsByUser_IdAndIdempotencyKey(String userId, String idempotencyKey);

    Optional<WalletTransaction> findByUser_IdAndIdempotencyKey(String userId, String idempotencyKey);

    List<WalletTransaction> findTop500ByOrderByCreatedAtDesc();

    List<WalletTransaction> findByUser_IdAndTypeAndCreatedAtGreaterThanEqual(
            String userId, WalletTransactionType type, Instant from);

    @Query("""
            select coalesce(sum(t.amount), 0) from WalletTransaction t
            where t.user.id = :userId and t.type = :type
            """)
    long sumAmountByUserAndType(@Param("userId") String userId,
            @Param("type") WalletTransactionType type);
}
