package com.ssafy.rawfishs.presentation.websocket.meeting.handler;

import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.timer.service.TimerService;
import com.ssafy.rawfishs.presentation.websocket.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.TIMER_STOP;

@RequiredArgsConstructor
@Component
public class TimerStopHandler implements MeetingEventHandler {
    private final TimerService timerService;

    @Override
    public MeetingEventType getEventType() {
        return TIMER_STOP;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        timerService.stopTimer(request, meetingId, SecurityUtil.extractUserId(principal));
    }
}
