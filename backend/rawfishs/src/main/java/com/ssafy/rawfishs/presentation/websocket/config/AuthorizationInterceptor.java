package com.ssafy.rawfishs.presentation.websocket.config;


import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.common.auth.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.util.regex.Pattern;

import static com.ssafy.rawfishs.common.response.error.ErrorType.MEETING_ACCESS_DENIED;

@Slf4j
@RequiredArgsConstructor
@Component
public class AuthorizationInterceptor implements ChannelInterceptor {
    private static final Pattern SEND_MEETING_DESTINATION_PATTERN = Pattern.compile("^/app/meetings/\\d+$");
    private static final String SUBSCRIBE_MEETING_PRIVATE_DESTINATION = "/user/queue/meeting"; // meetingId 넣었어야 했는데..
    private static final Pattern SUBSCRIBE_MEETING_PUBLIC_DESTINATION_PATTERN = Pattern.compile("^/topic/meetings/\\d+$");
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) return message;

        StompCommand command = accessor.getCommand();
        if (command == null) return message;

        String destination = accessor.getDestination();
        Long userId = SecurityUtil.extractUserId(accessor.getUser());

        switch (command) {
            case SUBSCRIBE -> handleSubscribe(destination, userId);
            case SEND -> handleSend(destination, userId);
            default -> {}
        }

        return message;
    }

    private void handleSubscribe(String destination, Long userId) {
        if (SUBSCRIBE_MEETING_PRIVATE_DESTINATION.equals(destination)) {
            validateMeetingAccess(userId);
        }

        if (destination != null && SUBSCRIBE_MEETING_PUBLIC_DESTINATION_PATTERN.matcher(destination).matches()) {
            Long meetingId = extractMeetingIdFrom(destination);
            validateMeetingAccess(userId, meetingId);
        }
    }

    private void handleSend(String destination, Long userId) {
        if (destination != null && SEND_MEETING_DESTINATION_PATTERN.matcher(destination).matches()) {
            Long meetingId = extractMeetingIdFrom(destination);
            validateMeetingAccess(userId, meetingId);
        }
    }

    private void validateMeetingAccess(Long userId) {
        if (!meetingParticipantStateRepository.existsUserCurrentMeeting(userId)) {
            throw new WebSocketException(MEETING_ACCESS_DENIED);
        }
    }

    private void validateMeetingAccess(Long userId, Long meetingId) {
        if (!meetingParticipantStateRepository.existsUserCurrentMeeting(userId, meetingId)) {
            throw new WebSocketException(MEETING_ACCESS_DENIED);
        }
    }

    private Long extractMeetingIdFrom(String destination) {
        String[] parts = destination.split("/");
        return Long.parseLong(parts[parts.length - 1]);
    }
}
