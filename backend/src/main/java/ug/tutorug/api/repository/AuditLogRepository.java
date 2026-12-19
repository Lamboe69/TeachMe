package ug.tutorug.api.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import ug.tutorug.api.domain.AuditLogEntry;

public interface AuditLogRepository extends JpaRepository<AuditLogEntry, String> {

    List<AuditLogEntry> findTop500ByOrderByCreatedAtDesc();
}
