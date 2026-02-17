package com.ssafy.rawfishs.presentation.websocket.meeting.handler.stt;

import com.ssafy.rawfishs.application.meeting.service.MeetingSttService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.STT_SYNC;

@RequiredArgsConstructor
@Component
public class SttSyncHandler implements MeetingEventHandler {
    private final MeetingSttService meetingSttService;

    @Override
    public MeetingEventType getEventType() {
        return STT_SYNC;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingSttService.syncSTT(request, meetingId, principal.getName());
    }
}
