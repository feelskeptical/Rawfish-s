package com.ssafy.rawfishs.presentation.websocket.config;

import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import com.ssafy.rawfishs.common.response.error.ErrorResponse;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.security.SignatureException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;

@Slf4j
@RequiredArgsConstructor
@Configuration
public class WebSocketErrorHandler extends StompSubProtocolErrorHandler {
    private final ObjectMapper objectMapper;

    @Override
    public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable ex) {
        if (ex instanceof MessageDeliveryException) {
            Throwable cause = ex.getCause();

            if (cause instanceof WebSocketException) {
                return sendErrorMessage(((WebSocketException) cause).getErrorType());
            }
            if (cause instanceof AuthenticationCredentialsNotFoundException) {
                return sendErrorMessage(ErrorType.FAILED_AUTHENTICATION);
            }
            if (cause instanceof ExpiredJwtException) {
                return sendErrorMessage(ErrorType.EXPIRED_ACCESS_TOKEN);
            }
            if (cause instanceof MalformedJwtException) {
                return sendErrorMessage(ErrorType.MALFORMED_ACCESS_TOKEN);
            }
            if (cause instanceof SignatureException) {
                return sendErrorMessage(ErrorType.INVALID_ACCESS_TOKEN);
            }
            if (cause instanceof JwtException) {
                return sendErrorMessage(ErrorType.UNKNOWN_TOKEN_ERROR);
            }
        }

        return super.handleClientMessageProcessingError(clientMessage, ex);
    }

    private Message<byte[]> sendErrorMessage(BaseErrorType errorType) {
        ErrorResponse errorResponse = ErrorResponse.from(errorType);

        StompHeaderAccessor headers = StompHeaderAccessor.create(StompCommand.ERROR);
        headers.setMessage(errorResponse.getMessage());
        headers.setLeaveMutable(true);

        String json = objectMapper.writeValueAsString(errorResponse);
        return MessageBuilder.createMessage(json.getBytes(StandardCharsets.UTF_8), headers.getMessageHeaders());
    }
}
