package ug.tutorug.api.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ug.tutorug.api.domain.Announcement;
import ug.tutorug.api.domain.AnnouncementAudience;

public interface AnnouncementRepository extends JpaRepository<Announcement, String> {

    List<Announcement> findAllByOrderByCreatedAtDesc();

    @Query("""
            select a from Announcement a
            where a.active = true
              and (a.expiresAt is null or a.expiresAt > :now)
              and a.audience in :audiences
            order by a.createdAt desc
            """)
    List<Announcement> findLive(@Param("now") Instant now,
            @Param("audiences") Collection<AnnouncementAudience> audiences);
}
