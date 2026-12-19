package ug.tutorug.api.service;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.domain.AuditAction;
import ug.tutorug.api.domain.AuditLogEntry;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.dto.response.AuditEntryResponse;
import ug.tutorug.api.repository.AuditLogRepository;

/**
 * Records admin mutations. Entries are written inside the caller's
 * transaction, so an action that rolls back leaves no audit entry behind.
 */
@Service
public class AuditService {

    public static final String TARGET_USER = "USER";
    public static final String TARGET_SESSION = "SESSION";
    public static final String TARGET_REVIEW = "REVIEW";
    public static final String TARGET_ANNOUNCEMENT = "ANNOUNCEMENT";
    public static final String TARGET_SETTINGS = "SETTINGS";
    public static final String TARGET_WALLET = "WALLET";

    private final AuditLogRepository repository;

    public AuditService(AuditLogRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(User admin, AuditAction action, String targetType, String targetId,
            String targetLabel, String details) {
        AuditLogEntry entry = new AuditLogEntry();
        entry.setAction(action);
        entry.setAdminId(admin.getId());
        entry.setAdminName(admin.getFullName());
        entry.setTargetType(targetType);
        entry.setTargetId(targetId);
        entry.setTargetLabel(truncate(targetLabel, 255));
        entry.setDetails(truncate(details, 1000));
        repository.save(entry);
    }

    @Transactional(readOnly = true)
    public List<AuditEntryResponse> latest() {
        return repository.findTop500ByOrderByCreatedAtDesc().stream()
                .map(AuditEntryResponse::from)
                .toList();
    }

    private static String truncate(String value, int max) {
        if (value == null) return null;
        return value.length() <= max ? value : value.substring(0, max - 1) + "…";
    }
}
