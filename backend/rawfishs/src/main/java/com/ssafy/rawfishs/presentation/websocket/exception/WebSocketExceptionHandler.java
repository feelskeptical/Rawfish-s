package com.ssafy.rawfishs.presentation.websocket.exception;

import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import com.ssafy.rawfishs.common.response.error.ErrorResponse;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.NonNull;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.web.bind.annotation.RestControllerAdvice;


import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_CHANNEL;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class WebSocketExceptionHandler {
    private final SimpMessageSendingOperations messageTemplate;

    @MessageExceptionHandler(WebSocketException.class)
    protected void handleWebSocketException(final WebSocketException e, SimpMessageHeaderAccessor accessor) {
        BaseErrorType error = e.getErrorType();
        log.error("[error] {}", error.getMessage());
        Long meetingId = extractMeetingId(accessor);
        messageTemplate.convertAndSend("/topic" + MEETING_CHANNEL + meetingId, ErrorResponse.from(error));
    }

    @MessageExceptionHandler(Exception.class)
    protected void handleException(final Exception e, SimpMessageHeaderAccessor accessor) {
        BaseErrorType error = ErrorType.INTERNAL_SERVER_ERROR;
        log.error("[error] {}", e);
        Long meetingId = extractMeetingId(accessor);
        messageTemplate.convertAndSend("/topic" + MEETING_CHANNEL + meetingId, ErrorResponse.from(error));
    }

    private Long extractMeetingId(SimpMessageHeaderAccessor accessor) {
        String destination = accessor.getDestination();
        String[] parts = destination.split("/");
        return Long.parseLong(parts[parts.length - 1]);
    }
}
