package com.ssafy.rawfishs.presentation.websocket.meeting.handler.meeting;

import com.ssafy.rawfishs.application.meeting.service.MeetingService;
import com.ssafy.rawfishs.common.auth.util.SecurityUtil;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_END;

@RequiredArgsConstructor
@Component
public class MeetingEndHandler implements MeetingEventHandler {
    private final MeetingService meetingService;

    @Override
    public MeetingEventType getEventType() {
        return MEETING_END;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingService.endMeeting(meetingId, request, SecurityUtil.extractUserId(principal));
    }
}
