package ug.tutorug.api.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import javax.crypto.SecretKey;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;
import ug.tutorug.api.config.AppProperties;
import ug.tutorug.api.domain.User;

/** Creates and verifies the signed JWTs used for bearer authentication. */
@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);
    private static final String DEFAULT_SECRET = "tutorug-development-secret-change-me-please-1234567890";
    private static final String CHAT_SCOPE = "chat";
    private static final long CHAT_TICKET_SECONDS = 60;

    private final SecretKey key;
    private final long expirationMillis;
    private final String issuer;

    public JwtService(AppProperties properties, Environment environment) {
        AppProperties.Jwt jwt = properties.getJwt();
        String secret = jwt.getSecret();
        boolean devOrTest = environment.acceptsProfiles(Profiles.of("dev", "test"));
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(
                    "JWT_SECRET is not set. Set it to a random value of at least 32 characters "
                            + "(for local development, run with the 'dev' profile).");
        }
        if (DEFAULT_SECRET.equals(secret)) {
            if (!devOrTest) {
                throw new IllegalStateException(
                        "The default development JWT secret is only allowed with the 'dev' or 'test' "
                                + "profile. Set JWT_SECRET to a strong random value.");
            }
            log.warn("[SECURITY] Using the default development JWT secret (dev/test profile only).");
        }
        if (secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT_SECRET must be at least 32 bytes long.");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationMillis = jwt.getExpirationMinutes() * 60_000L;
        this.issuer = jwt.getIssuer();
    }

    public String generateToken(User user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.getId())
                .issuer(issuer)
                .claim("role", user.getRole().name())
                .claim("email", user.getEmail())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusMillis(expirationMillis)))
                .signWith(key)
                .compact();
    }

    /**
     * Short-lived credential used only to open a chat WebSocket. Keeping it
     * separate from the access token means the long-lived token never has to
     * appear in a URL.
     */
    public String generateChatTicket(String userId, String sessionId) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(userId)
                .issuer(issuer)
                .claim("scope", CHAT_SCOPE)
                .claim("sessionId", sessionId)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(CHAT_TICKET_SECONDS)))
                .signWith(key)
                .compact();
    }

    /** Returns the user id encoded in an access token, or empty when invalid. */
    public Optional<String> extractUserId(String token) {
        return parseClaims(token)
                .filter(claims -> !CHAT_SCOPE.equals(claims.get("scope", String.class)))
                .map(Claims::getSubject);
    }

    /** Returns userId + role from an access token, or empty when invalid. */
    public Optional<UserClaims> extractUserClaims(String token) {
        return parseClaims(token)
                .filter(claims -> !CHAT_SCOPE.equals(claims.get("scope", String.class)))
                .map(claims -> {
                    String role = claims.get("role", String.class);
                    return new UserClaims(claims.getSubject(), role != null ? role : "STUDENT");
                });
    }

    public record UserClaims(String userId, String role) {}

    /** Resolve a chat ticket and the session it was issued for. */
    public Optional<ChatTicket> extractChatTicket(String token) {
        return parseClaims(token)
                .filter(claims -> CHAT_SCOPE.equals(claims.get("scope", String.class)))
                .filter(claims -> claims.getSubject() != null)
                .filter(claims -> claims.get("sessionId", String.class) != null)
                .map(claims -> new ChatTicket(
                        claims.getSubject(),
                        claims.get("sessionId", String.class)));
    }

    private Optional<Claims> parseClaims(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .requireIssuer(issuer)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            return Optional.of(claims);
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public record ChatTicket(String userId, String sessionId) {
    }
}
