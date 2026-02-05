package com.ssafy.rawfishs.presentation.websocket.config;

import com.ssafy.rawfishs.application.meeting.service.MeetingInfoService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.HOST;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_END;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_LEAVE;


@Slf4j
@RequiredArgsConstructor
@Component
public class WebSocketEventListener {
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingInfoService meetingInfoService;

    @EventListener
    public void connectHandle(SessionConnectEvent event) {
        logEvent(event.getMessage(), "연결");
    }

    @EventListener
    public void disconnectHandle(SessionDisconnectEvent event) {
        Authentication authentication = (Authentication) event.getUser();
        Long userId = null;

        if (authentication.getPrincipal() instanceof CustomUserDetails customUserDetails) {
            userId = customUserDetails.getUserId();
        }

        if (meetingParticipantStateRepository.existsUserCurrentMeetingKey(userId)) { // 미팅이 존재하는데 disconnect될 경우
            handleDisconnect(userId);
        }

        logEvent(event.getMessage(), "연결 해제");
    }

    private void handleDisconnect(Long userId) {
        Long meetingId = meetingParticipantStateRepository.getUserCurrentMeetingId(userId);
        String participantType = meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, userId, "participantType");

        // 미팅 호스트인 경우
        if (HOST.name().equals(participantType)) {
            meetingInfoService.endMeeting(
                    meetingId,
                    MeetingDto.Request.of(MEETING_END, null)
            );
        }
        else{ // 게스트인 경우
            meetingInfoService.leaveMeeting(
                    meetingId,
                    MeetingDto.Request.of(MEETING_LEAVE, null),
                    userId
            );
        }
    }

    private void logEvent(Message<?> message, String action) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(message);
        String sessionId = accessor.getSessionId();
        Authentication authentication = (Authentication) accessor.getUser();

        if (authentication.getPrincipal() instanceof CustomUserDetails customUserDetails) {
            log.info("[info] userId={}, sessionId={} {}", customUserDetails.getUserId(), sessionId, action);
        }
    }
}
