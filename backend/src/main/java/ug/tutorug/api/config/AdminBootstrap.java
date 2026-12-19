package ug.tutorug.api.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.service.WalletService;

/**
 * Creates the first admin account from {@code ADMIN_BOOTSTRAP_EMAIL} and
 * {@code ADMIN_BOOTSTRAP_PASSWORD} when both are set. It never changes an
 * existing account: if the email is already registered nothing happens, so
 * the variables can stay set (or be removed) after the first start.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final AppProperties properties;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final WalletService walletService;

    public AdminBootstrap(AppProperties properties, UserRepository userRepository,
            PasswordEncoder passwordEncoder, WalletService walletService) {
        this.properties = properties;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.walletService = walletService;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        String email = trimToEmpty(properties.getAdmin().getBootstrapEmail()).toLowerCase();
        String password = trimToEmpty(properties.getAdmin().getBootstrapPassword());
        if (email.isEmpty() || password.isEmpty()) return;

        if (password.length() < 12) {
            throw new IllegalStateException("ADMIN_BOOTSTRAP_PASSWORD must be at least 12 characters.");
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            log.info("Admin bootstrap skipped: an account for {} already exists.", email);
            return;
        }

        User admin = new User();
        admin.setFullName("Tutor UG Admin");
        admin.setEmail(email);
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setRole(UserRole.ADMIN);
        userRepository.save(admin);
        walletService.getOrCreate(admin.getId());
        log.info("Created bootstrap admin account {}.", email);
    }

    private static String trimToEmpty(String value) {
        return value == null ? "" : value.trim();
    }
}
