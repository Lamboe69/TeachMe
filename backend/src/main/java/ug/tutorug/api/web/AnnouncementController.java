package ug.tutorug.api.web;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ug.tutorug.api.dto.response.AnnouncementResponse;
import ug.tutorug.api.service.AnnouncementService;

/** Active announcements for any signed-in user, filtered by their role. */
@RestController
@RequestMapping("/api/announcements")
public class AnnouncementController {

    private final AnnouncementService announcementService;

    public AnnouncementController(AnnouncementService announcementService) {
        this.announcementService = announcementService;
    }

    @GetMapping
    public List<AnnouncementResponse> active() {
        return announcementService.listActiveForCurrentUser();
    }
}
