package ug.tutorug.api.repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.TutorProfile;

public interface TutorProfileRepository extends JpaRepository<TutorProfile, String> {

    /** Eagerly fetches the owning user to avoid LazyInitializationException in list queries. */
    @Query("select p from TutorProfile p join fetch p.user u where u.role = ug.tutorug.api.domain.UserRole.TUTOR")
    List<TutorProfile> findAllWithUser();

    /**
     * Locks the tutor's profile row for the rest of the transaction. Used to
     * serialise "accept" decisions for one tutor so two overlapping requests
     * cannot both be accepted concurrently.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from TutorProfile p where p.id = :id")
    java.util.Optional<TutorProfile> lockById(@Param("id") String id);
}
