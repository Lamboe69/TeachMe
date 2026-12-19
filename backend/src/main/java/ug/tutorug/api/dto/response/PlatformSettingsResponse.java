package ug.tutorug.api.dto.response;

/**
 * Runtime platform settings. {@code cancellationFreeHours} is null because the
 * cancellation policy has no penalty-free window (see CancellationPolicy).
 */
public record PlatformSettingsResponse(
        int platformFeePercent,
        Integer cancellationFreeHours,
        String timeZone) {
}
