package com.ssafy.rawfishs.presentation.websocket.config;

import com.ssafy.rawfishs.common.auth.jwt.JwtTokenAuthenticator;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;



import static com.ssafy.rawfishs.common.response.error.ErrorType.MEETING_ACCESS_DENIED;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;

@Slf4j
@RequiredArgsConstructor
@Component
public class JwtAuthenticationInterceptor implements ChannelInterceptor {
    private final JwtTokenAuthenticator jwtTokenAuthenticator;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
            String authHeader = accessor.getFirstNativeHeader(AUTHORIZATION);
            Authentication authentication = jwtTokenAuthenticator.attemptAuthentication(authHeader);
            accessor.setUser(authentication);
        }

        if (accessor != null && (StompCommand.SUBSCRIBE.equals(accessor.getCommand()) || StompCommand.SEND.equals(accessor.getCommand()))) {
            Authentication authentication = (Authentication) accessor.getUser();

            if (authentication == null || !authentication.isAuthenticated()) {
                throw new BusinessException(ErrorType.FAILED_AUTHENTICATION);
            }

            CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
            Long userId = userDetails.getUserId();

            // 해당 회의에 권한이 있는지 확인
            String destination = accessor.getDestination();

            if (destination.equals("/user/queue/error") || destination.equals("/user/queue/meeting")) { // TODO: 나중에 코드 수정 ㅎ
                return message;
            }

            String[] parts = destination.split("/");
            Long meetingId = Long.parseLong(parts[parts.length - 1]);

            if(!currentMeetingParticipantRepository.existsUserCurrentMeeting(userId, meetingId)){
                throw new WebSocketException(MEETING_ACCESS_DENIED);
            }
        }

        return message;
    }
}
