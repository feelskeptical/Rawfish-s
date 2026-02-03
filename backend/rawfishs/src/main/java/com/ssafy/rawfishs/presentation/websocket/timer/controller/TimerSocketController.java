package com.ssafy.rawfishs.presentation.websocket.timer.controller;

import com.ssafy.rawfishs.presentation.websocket.timer.dto.TimerDto;
import com.ssafy.rawfishs.presentation.websocket.timer.service.TimerService;
import com.ssafy.rawfishs.presentation.websocket.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Slf4j
@RequiredArgsConstructor
@Controller
public class TimerSocketController {
    private final TimerService timerService;

    @MessageMapping("/meetings/{meetingId}/timer/start")
    public void startTimer(TimerDto.StartRequest request, @DestinationVariable Long meetingId, Principal principal) {
        timerService.startTimer(meetingId, request, SecurityUtil.extractUserId(principal));
    }

    @MessageMapping("/meetings/{meetingId}/timer/end")
    public void stopTimer(@DestinationVariable Long meetingId, Principal principal) {
        timerService.stopTimer(meetingId, SecurityUtil.extractUserId(principal));
    }
}
