package ug.tutorug.api.chat;

import ug.tutorug.api.dto.response.MessageResponse;

/** Envelope pushed over the chat WebSocket. */
public record ChatEvent(String type, MessageResponse message) {
}
