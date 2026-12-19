package ug.tutorug.api.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ug.tutorug.api.domain.PlatformSetting;

public interface PlatformSettingRepository extends JpaRepository<PlatformSetting, String> {
}
