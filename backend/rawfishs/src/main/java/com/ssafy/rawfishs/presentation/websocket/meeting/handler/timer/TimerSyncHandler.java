package com.ssafy.rawfishs.presentation.websocket.meeting.handler.timer;

import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.application.meeting.service.MeetingTimerService;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.TIMER_SYNC;

@RequiredArgsConstructor
@Component
public class TimerSyncHandler implements MeetingEventHandler {
    private final MeetingTimerService meetingTimerService;

    @Override
    public MeetingEventType getEventType() {
        return TIMER_SYNC;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingTimerService.syncTimer(request, meetingId, principal.getName());
    }
}
