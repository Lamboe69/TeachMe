package ug.tutorug.api.chat;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import ug.tutorug.api.config.AppProperties;

/** Registers the native WebSocket endpoint used for live session chat. */
@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final ChatWebSocketHandler chatHandler;
    private final ChatHandshakeInterceptor handshakeInterceptor;
    private final AppProperties properties;

    public WebSocketConfig(
            ChatWebSocketHandler chatHandler,
            ChatHandshakeInterceptor handshakeInterceptor,
            AppProperties properties) {
        this.chatHandler = chatHandler;
        this.handshakeInterceptor = handshakeInterceptor;
        this.properties = properties;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(chatHandler, "/ws/sessions/*")
                .addInterceptors(handshakeInterceptor)
                .setAllowedOrigins(properties.getCors().getAllowedOrigins().toArray(String[]::new));
    }
}
