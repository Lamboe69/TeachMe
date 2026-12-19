package ug.tutorug.api.web;

import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ug.tutorug.api.dto.request.AdminReasonRequest;
import ug.tutorug.api.dto.request.CreateAnnouncementRequest;
import ug.tutorug.api.dto.request.FeatureTutorRequest;
import ug.tutorug.api.dto.request.PlatformWithdrawRequest;
import ug.tutorug.api.dto.request.ResolveDisputeRequest;
import ug.tutorug.api.dto.request.UnitDecisionRequest;
import ug.tutorug.api.dto.request.UpdateSettingsRequest;
import ug.tutorug.api.dto.request.RequestTutorChangesRequest;
import ug.tutorug.api.dto.request.VerifyTutorRequest;
import ug.tutorug.api.dto.request.WalletAdjustmentRequest;
import ug.tutorug.api.dto.response.AdminReviewResponse;
import ug.tutorug.api.dto.response.AdminSessionResponse;
import ug.tutorug.api.dto.response.AdminStatsResponse;
import ug.tutorug.api.dto.response.AdminUserDetailResponse;
import ug.tutorug.api.dto.response.AdminUserResponse;
import ug.tutorug.api.dto.response.AnnouncementResponse;
import ug.tutorug.api.dto.response.AuditEntryResponse;
import ug.tutorug.api.dto.response.MessageResponse;
import ug.tutorug.api.dto.response.PlatformSettingsResponse;
import ug.tutorug.api.dto.response.MonthlyRevenueResponse;
import ug.tutorug.api.dto.response.SessionResponse;
import ug.tutorug.api.dto.response.TransactionResponse;
import ug.tutorug.api.dto.response.WalletResponse;
import ug.tutorug.api.dto.response.AdminAssessmentResponse;
import ug.tutorug.api.service.AdminService;
import ug.tutorug.api.service.assessment.AssessmentService;

/**
 * Admin-only endpoints. Access is enforced twice: by role in SecurityConfig
 * and by a database role check in AdminService.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/stats")
    public AdminStatsResponse stats() {
        return adminService.getStats();
    }

    @GetMapping("/users")
    public List<AdminUserResponse> users() {
        return adminService.listUsers();
    }

    @GetMapping("/sessions")
    public List<AdminSessionResponse> sessions() {
        return adminService.listSessions();
    }

    @PostMapping("/sessions/{id}/resolve-dispute")
    public SessionResponse resolveDispute(
            @PathVariable String id, @Valid @RequestBody ResolveDisputeRequest request) {
        return adminService.resolveDispute(id, request.outcome(), request.note());
    }

    @GetMapping("/monthly-revenue")
    public List<MonthlyRevenueResponse> monthlyRevenue() {
        return adminService.getMonthlyRevenue();
    }

    @GetMapping("/wallet")
    public WalletResponse wallet() {
        return adminService.getPlatformWallet();
    }

    /** The platform ledger (fees, penalty shares, payouts). */
    @GetMapping("/wallet/transactions")
    public List<TransactionResponse> platformTransactions() {
        return adminService.listPlatformTransactions();
    }

    @GetMapping("/transactions")
    public List<TransactionResponse> transactions() {
        return adminService.listAllTransactions();
    }

    @PostMapping("/withdraw")
    public WalletResponse withdraw(@Valid @RequestBody PlatformWithdrawRequest request) {
        return adminService.withdrawPlatformFunds(request.amount(), request.phone());
    }

    // ── users ────────────────────────────────────────────────────────────────

    @GetMapping("/users/{id}")
    public AdminUserDetailResponse user(@PathVariable String id) {
        return adminService.getUser(id);
    }

    @PostMapping("/users/{id}/suspend")
    public AdminUserResponse suspend(@PathVariable String id, @Valid @RequestBody AdminReasonRequest request) {
        return adminService.suspendUser(id, request.reason());
    }

    @PostMapping("/users/{id}/reactivate")
    public AdminUserResponse reactivate(@PathVariable String id) {
        return adminService.reactivateUser(id);
    }

    @GetMapping("/users/{id}/assessments")
    public List<AdminAssessmentResponse> assessments(@PathVariable String id) {
        return adminService.listAssessments(id);
    }

    /** Always a download: an uploaded file must never render as a page on this origin. */
    @GetMapping("/assessment-documents/{id}")
    public ResponseEntity<byte[]> assessmentDocument(@PathVariable String id) {
        AssessmentService.Download file = adminService.downloadAssessmentDocument(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(file.fileName(), StandardCharsets.UTF_8).build().toString())
                .body(file.content());
    }

    @PostMapping("/users/{id}/units")
    public AdminUserResponse decideUnit(@PathVariable String id, @Valid @RequestBody UnitDecisionRequest request) {
        return adminService.decideTutorUnit(id, request.unit(), request.approved());
    }

    @PostMapping("/users/{id}/verify")
    public AdminUserResponse verify(@PathVariable String id, @Valid @RequestBody VerifyTutorRequest request) {
        return adminService.setTutorVerified(id, request.verified());
    }

    @PostMapping("/users/{id}/feature")
    public AdminUserResponse feature(@PathVariable String id, @Valid @RequestBody FeatureTutorRequest request) {
        return adminService.setTutorFeatured(id, request.featured());
    }

    @PostMapping("/users/{id}/request-changes")
    public AdminUserResponse requestChanges(
            @PathVariable String id, @Valid @RequestBody RequestTutorChangesRequest request) {
        return adminService.requestTutorChanges(id, request.note());
    }

    @PostMapping("/users/{id}/wallet-adjustment")
    public AdminUserResponse adjustWallet(
            @PathVariable String id, @Valid @RequestBody WalletAdjustmentRequest request) {
        return adminService.adjustWallet(id, request.amount(), request.reason());
    }

    // ── sessions ─────────────────────────────────────────────────────────────

    @PostMapping("/sessions/{id}/cancel")
    public AdminSessionResponse cancelSession(
            @PathVariable String id, @Valid @RequestBody AdminReasonRequest request) {
        return adminService.cancelSession(id, request.reason());
    }

    @GetMapping("/sessions/{id}/messages")
    public List<MessageResponse> sessionMessages(@PathVariable String id) {
        return adminService.listSessionMessages(id);
    }

    // ── reviews ──────────────────────────────────────────────────────────────

    @GetMapping("/reviews")
    public List<AdminReviewResponse> reviews() {
        return adminService.listReviews();
    }

    @PostMapping("/reviews/{id}/hide")
    public AdminReviewResponse hideReview(@PathVariable String id, @Valid @RequestBody AdminReasonRequest request) {
        return adminService.hideReview(id, request.reason());
    }

    @PostMapping("/reviews/{id}/restore")
    public AdminReviewResponse restoreReview(@PathVariable String id) {
        return adminService.restoreReview(id);
    }

    // ── announcements ────────────────────────────────────────────────────────

    @GetMapping("/announcements")
    public List<AnnouncementResponse> announcements() {
        return adminService.listAnnouncements();
    }

    @PostMapping("/announcements")
    public AnnouncementResponse createAnnouncement(@Valid @RequestBody CreateAnnouncementRequest request) {
        return adminService.createAnnouncement(request);
    }

    @PostMapping("/announcements/{id}/end")
    public AnnouncementResponse endAnnouncement(@PathVariable String id) {
        return adminService.endAnnouncement(id);
    }

    @DeleteMapping("/announcements/{id}")
    public ResponseEntity<Void> deleteAnnouncement(@PathVariable String id) {
        adminService.deleteAnnouncement(id);
        return ResponseEntity.noContent().build();
    }

    // ── settings & audit ─────────────────────────────────────────────────────

    @GetMapping("/settings")
    public PlatformSettingsResponse settings() {
        return adminService.getSettings();
    }

    @PutMapping("/settings")
    public PlatformSettingsResponse updateSettings(@Valid @RequestBody UpdateSettingsRequest request) {
        return adminService.updateSettings(request.platformFeePercent());
    }

    @GetMapping("/audit-log")
    public List<AuditEntryResponse> auditLog() {
        return adminService.listAuditLog();
    }
}
