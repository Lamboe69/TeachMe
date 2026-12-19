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

    List<TutoringSession> findByStatusAndScheduledAtBetween(
            SessionStatus status, LocalDateTime from, LocalDateTime to);

    /**
     * Returns true when the tutor already has an ACCEPTED session (other than
     * {@code excludeId}) whose time window overlaps the proposed
     * [start, start+duration) slot. Pass an id that matches nothing (e.g. "")
     * to check every session.
     */
    @Query("""
            select (count(s) > 0) from TutoringSession s
            where s.tutor.id = :tutorId
              and s.status = ug.tutorug.api.domain.SessionStatus.ACCEPTED
              and s.id <> :excludeId
              and s.scheduledAt < :newEnd
              and :newStart < timestampadd(MINUTE, s.durationMinutes, s.scheduledAt)
            """)
    boolean tutorHasOverlap(
            @Param("tutorId") String tutorId,
            @Param("newStart") LocalDateTime newStart,
            @Param("newEnd") LocalDateTime newEnd,
            @Param("excludeId") String excludeId);

    long countByStatus(SessionStatus status);

    @Query("select count(s) from TutoringSession s where s.student.id = :userId or s.tutor.id = :userId")
    long countInvolving(@Param("userId") String userId);

    List<TutoringSession> findByStatus(SessionStatus status);

    /** [studentId, count] rows, for the admin user list (avoids one query per user). */
    @Query("select s.student.id, count(s) from TutoringSession s group by s.student.id")
    List<Object[]> countGroupedByStudent();

    /** [tutorId, count] rows, for the admin user list. */
    @Query("select s.tutor.id, count(s) from TutoringSession s group by s.tutor.id")
    List<Object[]> countGroupedByTutor();
}
