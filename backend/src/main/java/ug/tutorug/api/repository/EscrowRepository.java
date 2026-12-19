package ug.tutorug.api.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.Escrow;

public interface EscrowRepository extends JpaRepository<Escrow, String> {

    @Query("select coalesce(sum(e.amount), 0) from Escrow e where e.status = :status")
    long sumAmountByStatus(@Param("status") ug.tutorug.api.domain.EscrowStatus status);
}
