package com.ssafy.rawfishs.presentation.websocket.config;


import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import static com.ssafy.rawfishs.common.response.error.ErrorType.MEETING_ACCESS_DENIED;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.ERROR_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static org.springframework.messaging.simp.stomp.StompCommand.SEND;
import static org.springframework.messaging.simp.stomp.StompCommand.SUBSCRIBE;

@Slf4j
@RequiredArgsConstructor
@Component
public class AuthorizationInterceptor implements ChannelInterceptor {
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;
    private static final String PRIVATE_CHANNEL_PREFIX = "/user/queue";

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor != null && (SUBSCRIBE.equals(accessor.getCommand()) || SEND.equals(accessor.getCommand()))) {
            String destination = accessor.getDestination();

            if ((PRIVATE_CHANNEL_PREFIX + ERROR_CHANNEL).equals(destination) ||(PRIVATE_CHANNEL_PREFIX + MEETING_PRIVATE_CHANNEL).equals(destination) ) {
                return message;
            }

            String[] parts = destination.split("/");
            Long meetingId = Long.parseLong(parts[parts.length - 1]);
            Long userId = SecurityUtil.extractUserId(accessor.getUser());

            if (!currentMeetingParticipantRepository.existsUserCurrentMeeting(userId, meetingId)) {
                throw new WebSocketException(MEETING_ACCESS_DENIED);
            }
        }
        return message;
    }
}
