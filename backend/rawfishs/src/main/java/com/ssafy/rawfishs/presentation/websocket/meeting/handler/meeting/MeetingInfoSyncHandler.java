package com.ssafy.rawfishs.presentation.websocket.meeting.handler.meeting;

import com.ssafy.rawfishs.application.meeting.service.MeetingInfoService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_INFO_SYNC;

@RequiredArgsConstructor
@Component
public class MeetingInfoSyncHandler implements MeetingEventHandler {
    private final MeetingInfoService meetingInfoService;

    @Override
    public MeetingEventType getEventType() {
        return MEETING_INFO_SYNC;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingInfoService.syncMeetingInfo(meetingId, request, principal.getName());
    }
}
