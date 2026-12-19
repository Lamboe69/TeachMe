package ug.tutorug.api.service;

import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.config.AppProperties;
import ug.tutorug.api.domain.PlatformSetting;
import ug.tutorug.api.dto.response.PlatformSettingsResponse;
import ug.tutorug.api.repository.PlatformSettingRepository;

/**
 * Settings admins can change at runtime. Each falls back to its configured
 * value (application.yml / environment) until an admin overrides it.
 */
@Service
public class PlatformSettingsService {

    static final String PLATFORM_FEE_PERCENT = "platformFeePercent";

    private final PlatformSettingRepository repository;
    private final AppProperties properties;

    public PlatformSettingsService(PlatformSettingRepository repository, AppProperties properties) {
        this.repository = repository;
        this.properties = properties;
    }

    /** Fee percent for NEW bookings; existing escrows keep the percent they snapshotted. */
    @Transactional(readOnly = true)
    public int platformFeePercent() {
        return repository.findById(PLATFORM_FEE_PERCENT)
                .map(PlatformSetting::getValue)
                .map(PlatformSettingsService::parseIntOrNull)
                .filter(v -> v != null && v >= 0 && v <= 100)
                .orElse(properties.getPlatformFeePercent());
    }

    @Transactional(readOnly = true)
    public PlatformSettingsResponse current() {
        return new PlatformSettingsResponse(platformFeePercent(), null, properties.getTimeZone());
    }

    @Transactional
    public void setPlatformFeePercent(int percent, String updatedBy) {
        PlatformSetting setting = repository.findById(PLATFORM_FEE_PERCENT).orElseGet(() -> {
            PlatformSetting s = new PlatformSetting();
            s.setKey(PLATFORM_FEE_PERCENT);
            return s;
        });
        setting.setValue(Integer.toString(percent));
        setting.setUpdatedAt(Instant.now());
        setting.setUpdatedBy(updatedBy);
        repository.save(setting);
    }

    private static Integer parseIntOrNull(String value) {
        try {
            return Integer.valueOf(value.trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
