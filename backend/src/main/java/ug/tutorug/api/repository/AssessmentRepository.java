package ug.tutorug.api.repository;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.Assessment;

public interface AssessmentRepository extends JpaRepository<Assessment, String> {

    List<Assessment> findByTutorIdOrderByCreatedAtDesc(String tutorId);

    long countByTutorIdAndCreatedAtAfter(String tutorId, Instant since);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Assessment a where a.id = :id and a.tutorId = :tutorId")
    Optional<Assessment> lockOwned(@Param("id") String id, @Param("tutorId") String tutorId);
}
