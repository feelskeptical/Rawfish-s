package com.ssafy.rawfishs.presentation.websocket.exception;

import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import com.ssafy.rawfishs.common.response.error.ErrorResponse;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.web.bind.annotation.RestControllerAdvice;


import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.ERROR_CHANNEL;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class WebSocketExceptionHandler {
    private final SimpMessageSendingOperations messageTemplate;

    @MessageExceptionHandler(WebSocketException.class)
    protected void handleWebSocketException(final WebSocketException e, SimpMessageHeaderAccessor accessor) {
        BaseErrorType error = e.getErrorType();
        log.error("[error] {}", error.getMessage());
        Principal principal = accessor.getUser();
        messageTemplate.convertAndSendToUser(principal.getName(), "/queue" + ERROR_CHANNEL, ErrorResponse.from(error));
    }

    @MessageExceptionHandler(Exception.class)
    protected void handleException(final Exception e, SimpMessageHeaderAccessor accessor) {
        BaseErrorType error = ErrorType.INTERNAL_SERVER_ERROR;
        log.error("[error] {}", e);
        Principal principal = accessor.getUser();
        messageTemplate.convertAndSendToUser(principal.getName(), "/queue" + ERROR_CHANNEL, ErrorResponse.from(error));
    }
}
