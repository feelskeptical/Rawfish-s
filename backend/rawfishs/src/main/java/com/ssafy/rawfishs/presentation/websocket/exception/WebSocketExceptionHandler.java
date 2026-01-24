package com.ssafy.rawfishs.presentation.websocket.exception;

import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import com.ssafy.rawfishs.common.response.error.ErrorResponse;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_CHANNEL;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class WebSocketExceptionHandler {
    private final SimpMessageSendingOperations messageTemplate;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;

    @MessageExceptionHandler(WebSocketException.class)
    protected void handleWebSocketException(final WebSocketException e, Principal principal, SimpMessageHeaderAccessor accessor) {
        BaseErrorType error = e.getErrorType();
        log.error("[error] {}", error.getMessage());
        Long meetingId = findUserMeetingId(principal);
        messageTemplate.convertAndSend("/topic" + MEETING_CHANNEL + meetingId, ErrorResponse.from(error));
    }

    @MessageExceptionHandler(Exception.class)
    protected void handleException(final Exception e, Principal principal, SimpMessageHeaderAccessor accessor) {
        BaseErrorType error = ErrorType.INTERNAL_SERVER_ERROR;
        log.error("[error] {}", e);
        Long meetingId = findUserMeetingId(principal);
        messageTemplate.convertAndSend("/topic" + MEETING_CHANNEL + meetingId, ErrorResponse.from(error));
    }

    private Long findUserMeetingId(Principal principal) {
        Authentication authentication = (Authentication) principal;
        CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
        Long userId = userDetails.getUserId();
        return currentMeetingParticipantRepository.getCurrentMeetingIdByUserId(userId);
    }
}
