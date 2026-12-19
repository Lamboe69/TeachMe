package ug.tutorug.api.dto.response;

public record AdminStatsResponse(
        long totalRevenue,
        long pendingEscrow,
        long totalSessions,
        long completedSessions,
        long cancelledSessions,
        long activeTutors,
        long totalStudents,
        long totalUsers,
        long platformWalletBalance) {
}
