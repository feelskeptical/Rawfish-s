package com.ssafy.rawfishs.presentation.websocket.meeting.handler;

import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;

import java.security.Principal;

public interface MeetingEventHandler {
    MeetingEventType getEventType();
    void handle(MeetingDto.Request request, Long meetingId, Principal principal);
}
