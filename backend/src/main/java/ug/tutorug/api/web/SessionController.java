package ug.tutorug.api.web;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ug.tutorug.api.dto.request.CreateReviewRequest;
import ug.tutorug.api.dto.request.CreateSessionRequest;
import ug.tutorug.api.dto.request.DisputeRequest;
import ug.tutorug.api.dto.request.SendMessageRequest;
import ug.tutorug.api.dto.request.UpdateSessionStatusRequest;
import ug.tutorug.api.dto.response.CancelPreviewResponse;
import ug.tutorug.api.dto.response.ChatTicketResponse;
import ug.tutorug.api.dto.response.MessageResponse;
import ug.tutorug.api.dto.response.ReviewResponse;
import ug.tutorug.api.dto.response.SessionResponse;
import ug.tutorug.api.service.ReviewService;
import ug.tutorug.api.service.SessionService;

@RestController
@RequestMapping("/api/sessions")
public class SessionController {

    private final SessionService sessionService;
    private final ReviewService reviewService;

    public SessionController(SessionService sessionService, ReviewService reviewService) {
        this.sessionService = sessionService;
        this.reviewService = reviewService;
    }

    @GetMapping("/my")
    public List<SessionResponse> mine() {
        return sessionService.listMine();
    }

    @PostMapping
    public SessionResponse create(@Valid @RequestBody CreateSessionRequest request) {
        return sessionService.create(request);
    }

    @GetMapping("/{id}")
    public SessionResponse get(@PathVariable String id) {
        return sessionService.get(id);
    }

    /** Returns the exact penalty figures before the user confirms cancellation. */
    @GetMapping("/{id}/cancel-preview")
    public CancelPreviewResponse cancelPreview(@PathVariable String id) {
        return sessionService.getCancelPreview(id);
    }

    @PatchMapping("/{id}/status")
    public SessionResponse updateStatus(
            @PathVariable String id,
            @Valid @RequestBody UpdateSessionStatusRequest request) {
        return sessionService.updateStatus(id, request.status(), request.reason(),
                request.cancellationReason());
    }

    /**
     * Either party can request a mutual (no-penalty) cancellation.
     * If the other party has already requested one within 24 h, the session
     * is cancelled immediately with a full refund to both sides.
     */
    @PostMapping("/{id}/mutual-cancel")
    public SessionResponse mutualCancel(
            @PathVariable String id,
            @RequestBody(required = false) UpdateSessionStatusRequest request) {
        String reason = request != null ? request.cancellationReason() : null;
        return sessionService.requestMutualCancel(id, reason);
    }

    /** Report a problem with a session that has started; holds the fee for admin review. */
    @PostMapping("/{id}/dispute")
    public SessionResponse dispute(
            @PathVariable String id, @Valid @RequestBody DisputeRequest request) {
        return sessionService.raiseDispute(id, request.reason());
    }

    @PostMapping("/{id}/reviews")
    public ReviewResponse review(
            @PathVariable String id,
            @Valid @RequestBody CreateReviewRequest request) {
        return reviewService.create(id, request);
    }

    @PostMapping("/{id}/ws-ticket")
    public ChatTicketResponse chatTicket(@PathVariable String id) {
        return sessionService.createChatTicket(id);
    }

    @GetMapping("/{id}/messages")
    public List<MessageResponse> messages(@PathVariable String id) {
        return sessionService.listMessages(id);
    }

    @PostMapping("/{id}/messages")
    public MessageResponse sendMessage(
            @PathVariable String id,
            @Valid @RequestBody SendMessageRequest request) {
        return sessionService.sendMessage(id, request.body());
    }
}
