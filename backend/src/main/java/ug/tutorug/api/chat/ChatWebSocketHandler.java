package ug.tutorug.api.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import ug.tutorug.api.dto.response.MessageResponse;

/**
 * Keeps the open sockets for each session chat and fans out newly persisted
 * messages. Sending still goes through the REST endpoint, so every message is
 * validated and stored before the recipient receives it live.
 */
@Component
public class ChatWebSocketHandler extends TextWebSocketHandler {

    public static final String SESSION_ID_ATTRIBUTE = "chatSessionId";
    public static final String USER_ID_ATTRIBUTE = "chatUserId";
    private static final String DECORATED_SESSION_ATTRIBUTE = "chatDecoratedSession";

    private static final Logger log = LoggerFactory.getLogger(ChatWebSocketHandler.class);

    private final ObjectMapper objectMapper;
    private final Map<String, Set<WebSocketSession>> sessions = new ConcurrentHashMap<>();

    public ChatWebSocketHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        String sessionId = attribute(session, SESSION_ID_ATTRIBUTE);
        if (sessionId == null) {
            session.close(CloseStatus.BAD_DATA);
            return;
        }

        WebSocketSession safeSession =
                new ConcurrentWebSocketSessionDecorator(session, 5_000, 64 * 1024);
        session.getAttributes().put(DECORATED_SESSION_ATTRIBUTE, safeSession);
        sessions.computeIfAbsent(sessionId, key -> ConcurrentHashMap.newKeySet())
                .add(safeSession);

        send(safeSession, Map.of("type", "ready", "sessionId", sessionId));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        JsonNode payload = objectMapper.readTree(message.getPayload());
        if ("ping".equals(payload.path("type").asText())) {
            Object decorated = session.getAttributes().get(DECORATED_SESSION_ATTRIBUTE);
            WebSocketSession target =
                    decorated instanceof WebSocketSession wrapped ? wrapped : session;
            send(target, Map.of("type", "pong"));
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        String sessionId = attribute(session, SESSION_ID_ATTRIBUTE);
        if (sessionId == null) return;

        Set<WebSocketSession> audience = sessions.get(sessionId);
        if (audience == null) return;

        audience.removeIf(open -> open.getId().equals(session.getId()));
        if (audience.isEmpty()) {
            sessions.remove(sessionId, audience);
        }
    }

    /** Push a persisted message to everyone currently watching this session. */
    public void broadcast(String sessionId, MessageResponse message) {
        Set<WebSocketSession> audience = sessions.get(sessionId);
        if (audience == null || audience.isEmpty()) return;

        String payload;
        try {
            payload = objectMapper.writeValueAsString(new ChatEvent("message", message));
        } catch (IOException ex) {
            log.warn("Could not serialise chat event for session {}", sessionId, ex);
            return;
        }

        for (WebSocketSession session : List.copyOf(audience)) {
            if (!session.isOpen()) {
                audience.remove(session);
                continue;
            }
            try {
                session.sendMessage(new TextMessage(payload));
            } catch (IOException ex) {
                audience.remove(session);
                log.debug("Dropping closed chat socket {}", session.getId(), ex);
            }
        }
    }

    private void send(WebSocketSession session, Object payload) throws IOException {
        session.sendMessage(new TextMessage(objectMapper.writeValueAsString(payload)));
    }

    private String attribute(WebSocketSession session, String name) {
        Object value = session.getAttributes().get(name);
        return value instanceof String text ? text : null;
    }
}
