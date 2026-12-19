package ug.tutorug.api.security;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import ug.tutorug.api.error.ApiException;

/**
 * Slows down password guessing: after {@link #MAX_FAILURES} failed logins for
 * the same email from the same client within {@link #WINDOW}, further attempts
 * are refused until the window passes.
 *
 * <p>In-memory and per-instance on purpose (no new infrastructure). When the
 * API runs on several instances, move this to a shared store such as Redis.
 */
@Component
public class LoginAttemptLimiter {

    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int MAX_TRACKED_KEYS = 50_000;

    private final Map<String, Attempts> attempts = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttemptLimiter() {
        this(Clock.systemUTC());
    }

    LoginAttemptLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Key on email + client address so one attacker cannot lock out a user everywhere. */
    public String clientKey(String email) {
        return email + "|" + clientAddress();
    }

    public void checkAllowed(String key) {
        Attempts current = attempts.get(key);
        if (current == null) return;
        Instant now = clock.instant();
        if (current.windowStart.plus(WINDOW).isBefore(now)) {
            attempts.remove(key, current);
            return;
        }
        if (current.failures >= MAX_FAILURES) {
            long minutes = Math.max(1,
                    Duration.between(now, current.windowStart.plus(WINDOW)).toMinutes() + 1);
            throw new ApiException(429,
                    "Too many failed sign-in attempts. Try again in " + minutes + " minute"
                            + (minutes == 1 ? "" : "s") + ".");
        }
    }

    public void recordFailure(String key) {
        Instant now = clock.instant();
        if (attempts.size() > MAX_TRACKED_KEYS) {
            attempts.values().removeIf(a -> a.windowStart.plus(WINDOW).isBefore(now));
        }
        attempts.compute(key, (k, current) -> {
            if (current == null || current.windowStart.plus(WINDOW).isBefore(now)) {
                return new Attempts(now, 1);
            }
            return new Attempts(current.windowStart, current.failures + 1);
        });
    }

    public void recordSuccess(String key) {
        attempts.remove(key);
    }

    private static String clientAddress() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletRequest request = attrs.getRequest();
            return request.getRemoteAddr();
        }
        return "unknown";
    }

    private record Attempts(Instant windowStart, int failures) {
    }
}
