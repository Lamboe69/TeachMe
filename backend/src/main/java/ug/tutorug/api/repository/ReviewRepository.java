package ug.tutorug.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.Review;

public interface ReviewRepository extends JpaRepository<Review, String> {

    List<Review> findByTutor_IdOrderByCreatedAtDesc(String tutorId);

    Optional<Review> findBySession_Id(String sessionId);

    boolean existsBySession_Id(String sessionId);

    long countByTutor_Id(String tutorId);

    /** Public view: reviews an admin has not hidden. */
    List<Review> findByTutor_IdAndHiddenFalseOrderByCreatedAtDesc(String tutorId);

    /** Reviews a user received (as tutor) or wrote (as student), newest first. */
    @Query("""
            select r from Review r join fetch r.tutor join fetch r.student left join fetch r.session
            where r.tutor.id = :userId or r.student.id = :userId
            order by r.createdAt desc
            """)
    List<Review> findInvolving(@Param("userId") String userId);

    /** Every review for moderation, hidden ones included, newest first. */
    @Query("""
            select r from Review r join fetch r.tutor join fetch r.student left join fetch r.session
            order by r.createdAt desc
            """)
    List<Review> findAllForModeration();
}
