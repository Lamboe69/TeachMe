package ug.tutorug.api.service;

import java.util.Map;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.dto.request.LoginRequest;
import ug.tutorug.api.dto.request.RegisterRequest;
import ug.tutorug.api.dto.response.AuthResponse;
import ug.tutorug.api.dto.response.UserResponse;
import ug.tutorug.api.error.ApiException;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.security.CurrentUser;
import ug.tutorug.api.security.JwtService;
import ug.tutorug.api.security.LoginAttemptLimiter;

@Service
public class AuthService {

    public static final String SUSPENDED_MESSAGE = "This account has been suspended. Contact support.";

    private final UserRepository userRepository;
    private final TutorProfileRepository tutorProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final WalletService walletService;
    private final CurrentUser currentUser;
    private final NotificationService notificationService;
    private final LoginAttemptLimiter loginAttemptLimiter;

    public AuthService(
            UserRepository userRepository,
            TutorProfileRepository tutorProfileRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            WalletService walletService,
            CurrentUser currentUser,
            NotificationService notificationService,
            LoginAttemptLimiter loginAttemptLimiter) {
        this.loginAttemptLimiter = loginAttemptLimiter;
        this.userRepository = userRepository;
        this.tutorProfileRepository = tutorProfileRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.walletService = walletService;
        this.currentUser = currentUser;
        this.notificationService = notificationService;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase();
        // Only STUDENT and TUTOR accounts can be self-registered. Admins are
        // created out of band (see AdminBootstrap), never through this endpoint.
        if (request.role() != UserRole.STUDENT && request.role() != UserRole.TUTOR) {
            throw ApiException.badRequest("Choose whether you are joining as a student or a tutor.",
                    "role", "Choose student or tutor.");
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ApiException(409,
                    "An account with that email already exists. Try logging in instead.",
                    Map.of("email", "An account with that email already exists."));
        }

        User user = new User();
        user.setFullName(request.fullName().trim());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(request.role());
        userRepository.save(user);

        if (user.getRole() == UserRole.TUTOR) {
            TutorProfile profile = new TutorProfile();
            profile.setUser(user);
            profile.setHourlyRate(0);
            tutorProfileRepository.save(profile);
            user.setTutorProfile(profile);
        }

        walletService.getOrCreate(user.getId());
        notificationService.welcome(user.getEmail(), user.getFullName(), user.getRole().name());
        return toAuthResponse(user);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String email = request.email().trim().toLowerCase();
        String clientKey = loginAttemptLimiter.clientKey(email);
        loginAttemptLimiter.checkAllowed(clientKey);

        User user = userRepository.findByEmailIgnoreCase(email)
                .filter(u -> !WalletService.PLATFORM_ACCOUNT_ID.equals(u.getId()))
                .orElse(null);
        if (user == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            loginAttemptLimiter.recordFailure(clientKey);
            throw new ApiException(401,
                    "That email and password combination does not match our records.",
                    Map.of("password",
                            "That email and password combination does not match our records."));
        }

        loginAttemptLimiter.recordSuccess(clientKey);
        // Checked only after the password matched, so this does not reveal which emails exist.
        if (user.isSuspended()) {
            throw ApiException.forbidden(SUSPENDED_MESSAGE);
        }
        return toAuthResponse(user);
    }

    @Transactional(readOnly = true)
    public UserResponse me() {
        return UserResponse.from(currentUser.requireUser());
    }

    /** Stateless bearer auth: there is no server-side session to end. */
    public void logout() {
        // No-op.
    }

    /**
     * Password reset is not part of the MVP contract. We accept the request and
     * answer neutrally rather than pretending an email was sent.
     */
    public void requestPasswordReset(String email) {
        // No-op: the frontend only calls this when the feature is enabled.
    }

    private AuthResponse toAuthResponse(User user) {
        String token = jwtService.generateToken(user);
        return new AuthResponse(token, "Bearer", user.getId(), user.getRole(),
                UserResponse.from(user));
    }
}
