package ug.tutorug.api.service;

import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.domain.AnnouncementAudience;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.dto.response.AnnouncementResponse;
import ug.tutorug.api.repository.AnnouncementRepository;
import ug.tutorug.api.security.CurrentUser;

/** Live announcements for the signed-in user. Admin management lives in AdminService. */
@Service
public class AnnouncementService {

    private final AnnouncementRepository repository;
    private final CurrentUser currentUser;

    public AnnouncementService(AnnouncementRepository repository, CurrentUser currentUser) {
        this.repository = repository;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public List<AnnouncementResponse> listActiveForCurrentUser() {
        User user = currentUser.requireUser();
        Set<AnnouncementAudience> audiences = switch (user.getRole()) {
            case STUDENT -> EnumSet.of(AnnouncementAudience.ALL, AnnouncementAudience.STUDENTS);
            case TUTOR -> EnumSet.of(AnnouncementAudience.ALL, AnnouncementAudience.TUTORS);
            case ADMIN -> EnumSet.allOf(AnnouncementAudience.class);
        };
        return repository.findLive(Instant.now(), audiences).stream()
                .map(AnnouncementResponse::from)
                .toList();
    }
}
