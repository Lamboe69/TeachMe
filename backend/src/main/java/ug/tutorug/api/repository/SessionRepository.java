package ug.tutorug.api.repository;

import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.SessionStatus;
import ug.tutorug.api.domain.TutoringSession;

public interface SessionRepository extends JpaRepository<TutoringSession, String> {

    List<TutoringSession> findByStudent_IdOrTutor_Id(String studentId, String tutorId);

    @Query("""
            select (count(s) > 0) from TutoringSession s
            where s.id = :sessionId and (s.student.id = :userId or s.tutor.id = :userId)
            """)
    boolean isParticipant(@Param("sessionId") String sessionId, @Param("userId") String userId);

    List<TutoringSession> findByTutor_IdAndStudent_IdAndStatus(
            String tutorId, String studentId, SessionStatus status);

    long countByTutor_IdAndStatus(String tutorId, SessionStatus status);

    List<TutoringSession> findByStatusAndScheduledAtBefore(
            SessionStatus status, LocalDateTime cutoff);
}
