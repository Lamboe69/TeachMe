package ug.tutorug.api.dto.response;

import java.util.List;

/** Everything about one user, for the admin user drawer. */
public record AdminUserDetailResponse(
        AdminUserResponse user,
        List<AdminSessionResponse> sessions,
        List<TransactionResponse> transactions,
        List<AdminReviewResponse> reviews) {
}
