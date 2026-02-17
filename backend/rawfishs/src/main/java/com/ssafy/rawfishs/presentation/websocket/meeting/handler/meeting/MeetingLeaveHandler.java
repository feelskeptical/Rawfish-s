package com.ssafy.rawfishs.presentation.websocket.meeting.handler.meeting;

import com.ssafy.rawfishs.application.meeting.service.MeetingParticipantService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.common.auth.util.SecurityUtil;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_LEAVE;

@RequiredArgsConstructor
@Component
public class MeetingLeaveHandler implements MeetingEventHandler {
    private final MeetingParticipantService meetingParticipantService;

    @Override
    public MeetingEventType getEventType() {
        return MEETING_LEAVE;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingParticipantService.leaveMeeting(meetingId, request, SecurityUtil.extractUserId(principal));
    }
}
