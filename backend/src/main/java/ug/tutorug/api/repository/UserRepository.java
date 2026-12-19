package ug.tutorug.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.User;

public interface UserRepository extends JpaRepository<User, String> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    long countByRole(ug.tutorug.api.domain.UserRole role);

    List<User> findByIdNotOrderByCreatedAtDesc(String excludedId);

    /** Cheap per-request check used by the JWT filter; empty when the user no longer exists. */
    @Query("select u.suspended from User u where u.id = :id")
    Optional<Boolean> findSuspendedById(@Param("id") String id);
}
