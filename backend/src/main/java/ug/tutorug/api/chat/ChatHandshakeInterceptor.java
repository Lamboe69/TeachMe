package ug.tutorug.api.chat;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;
import ug.tutorug.api.repository.SessionRepository;
import ug.tutorug.api.security.JwtService;

/**
 * Authenticates the WebSocket handshake with a short-lived ticket scoped to a
 * single session. The ticket is obtained through the normal authenticated REST
 * API, so the access token is never placed in a WebSocket URL.
 */
@Component
public class ChatHandshakeInterceptor implements HandshakeInterceptor {

    private static final String PATH_PREFIX = "/ws/sessions/";

    private final JwtService jwtService;
    private final SessionRepository sessionRepository;

    public ChatHandshakeInterceptor(JwtService jwtService, SessionRepository sessionRepository) {
        this.jwtService = jwtService;
        this.sessionRepository = sessionRepository;
    }

    @Override
    public boolean beforeHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Map<String, Object> attributes) {

        String sessionId = sessionIdFrom(request);
        String ticket = UriComponentsBuilder.fromUri(request.getURI())
                .build()
                .getQueryParams()
                .getFirst("ticket");

        JwtService.ChatTicket claims = ticket == null
                ? null
                : jwtService.extractChatTicket(ticket).orElse(null);
        if (sessionId == null || claims == null || !sessionId.equals(claims.sessionId())) {
            response.setStatusCode(HttpStatus.UNAUTHORIZED);
            return false;
        }

        if (!sessionRepository.existsById(sessionId)) {
            response.setStatusCode(HttpStatus.NOT_FOUND);
            return false;
        }
        if (!sessionRepository.isParticipant(sessionId, claims.userId())) {
            response.setStatusCode(HttpStatus.FORBIDDEN);
            return false;
        }

        attributes.put(ChatWebSocketHandler.SESSION_ID_ATTRIBUTE, sessionId);
        attributes.put(ChatWebSocketHandler.USER_ID_ATTRIBUTE, claims.userId());
        return true;
    }

    @Override
    public void afterHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Exception exception) {
        // Nothing to clean up.
    }

    private String sessionIdFrom(ServerHttpRequest request) {
        String path = request.getURI().getPath();
        int start = path.indexOf(PATH_PREFIX);
        if (start < 0) return null;

        String sessionId = path.substring(start + PATH_PREFIX.length());
        int slash = sessionId.indexOf('/');
        if (slash >= 0) sessionId = sessionId.substring(0, slash);
        return sessionId.isBlank() ? null : sessionId;
    }
}
