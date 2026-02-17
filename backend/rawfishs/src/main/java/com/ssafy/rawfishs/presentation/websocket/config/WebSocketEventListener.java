package com.ssafy.rawfishs.presentation.websocket.config;

import com.ssafy.rawfishs.application.meeting.service.MeetingParticipantService;
import com.ssafy.rawfishs.application.meeting.service.MeetingService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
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

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_END;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_LEAVE;


@Slf4j
@RequiredArgsConstructor
@Component
public class WebSocketEventListener {
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingService meetingService;
    private final MeetingParticipantService meetingParticipantService;
    private final DisconnectionGracePeriodManager gracePeriodManager;

    @EventListener
    public void connectHandle(SessionConnectEvent event) {
        Authentication authentication = (Authentication) event.getUser();

        if (authentication != null && authentication.getPrincipal() instanceof CustomUserDetails customUserDetails) {
            Long userId = customUserDetails.getUserId();

            if (gracePeriodManager.cancelScheduledDisconnection(userId)) { // 재연결 시 예약된 연결 종료 작업 취소
                log.info("[WebSocket] 사용자 {} 재연결 성공. 연결 종료 처리 취소됨", userId);
            }
        }

        logEvent(event.getMessage(), "연결");
    }

    @EventListener
    public void disconnectHandle(SessionDisconnectEvent event) {
        Authentication authentication = (Authentication) event.getUser();

        if (authentication != null && authentication.getPrincipal() instanceof CustomUserDetails customUserDetails) {
            Long userId = customUserDetails.getUserId();

            if (meetingParticipantStateRepository.existsUserCurrentMeeting(userId)) { // 회의에 참여중인 경우
                gracePeriodManager.scheduleDisconnection(userId, () -> handleDisconnect(userId)); // 즉시 처리하지 않고 30초 유예 기간 후 처리
            }
        }

        logEvent(event.getMessage(), "연결 해제");
    }

    private void handleDisconnect(Long userId) {
        Long meetingId = meetingParticipantStateRepository.findUserCurrentMeetingId(userId)
                .orElseThrow(()-> new WebSocketException(ErrorType.CURRENT_MEETING_NOT_FOUND));

        MeetingParticipantState meetingParticipant = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, userId)
                .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

        switch (meetingParticipant.participantType()) {
            case HOST ->
                    meetingService.endMeeting(meetingId, MeetingDto.Request.of(MEETING_END,null),userId);
            case PARTICIPANT ->
                    meetingParticipantService.leaveMeeting(meetingId, MeetingDto.Request.of(MEETING_LEAVE, null), userId);
        }
    }

    private void logEvent(Message<?> message, String action) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(message);
        String sessionId = accessor.getSessionId();
        Authentication authentication = (Authentication) accessor.getUser();

        if (authentication != null && authentication.getPrincipal() instanceof CustomUserDetails customUserDetails) {
            log.info("[info] userId={}, sessionId={} {}", customUserDetails.getUserId(), sessionId, action);
        }
    }
}
