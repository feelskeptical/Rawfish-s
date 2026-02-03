package com.ssafy.rawfishs.presentation.websocket.meeting.handler;

import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.timer.dto.TimerDto;
import com.ssafy.rawfishs.presentation.websocket.timer.service.TimerService;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import com.ssafy.rawfishs.presentation.websocket.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.TIMER_START;

@RequiredArgsConstructor
@Component
public class TimerStartHandler implements MeetingEventHandler {
    private final TimerService timerService;
    private final JsonConverter jsonConverter;

    @Override
    public MeetingEventType getEventType() {
        return TIMER_START;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        TimerDto.StartRequest payload = jsonConverter.convert(request.payload(), TimerDto.StartRequest.class);
        timerService.startTimer(meetingId, payload, SecurityUtil.extractUserId(principal));
    }
}
