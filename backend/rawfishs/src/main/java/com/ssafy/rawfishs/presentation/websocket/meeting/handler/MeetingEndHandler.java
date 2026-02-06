package com.ssafy.rawfishs.presentation.websocket.meeting.handler;

import com.ssafy.rawfishs.application.meeting.service.MeetingEndService;
import com.ssafy.rawfishs.application.meeting.service.MeetingInfoService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_END;

@RequiredArgsConstructor
@Component
public class MeetingEndHandler implements MeetingEventHandler{
    private final MeetingEndService meetingEndService;

    @Override
    public MeetingEventType getEventType() {
        return MEETING_END;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingEndService.processEndMeetingAsync(meetingId);
    }
}
