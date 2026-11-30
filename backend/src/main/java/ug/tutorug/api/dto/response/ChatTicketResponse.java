package ug.tutorug.api.dto.response;

/** Short-lived credential used to authenticate a chat WebSocket handshake. */
public record ChatTicketResponse(String ticket, long expiresIn) {
}
