package ug.tutorug.api.dto.response;

import ug.tutorug.api.domain.Review;
import ug.tutorug.api.domain.User;

/** A review as an admin sees it, hidden ones included. */
public record AdminReviewResponse(
        String id,
        String sessionId,
        String subject,
        int rating,
        String comment,
        String createdAt,
        boolean hidden,
        String hiddenReason,
        Person tutor,
        Person student) {

    public record Person(String id, String fullName, String avatarUrl) {
        static Person of(User user) {
            return new Person(user.getId(), user.getFullName(), user.getAvatarUrl());
        }
    }

    public static AdminReviewResponse from(Review review) {
        return new AdminReviewResponse(
                review.getId(),
                review.getSession() == null ? null : review.getSession().getId(),
                review.getSession() == null ? null : review.getSession().getSubject(),
                review.getRating(),
                review.getComment(),
                review.getCreatedAt() == null ? null : review.getCreatedAt().toString(),
                review.isHidden(),
                review.getHiddenReason(),
                Person.of(review.getTutor()),
                Person.of(review.getStudent()));
    }
}
