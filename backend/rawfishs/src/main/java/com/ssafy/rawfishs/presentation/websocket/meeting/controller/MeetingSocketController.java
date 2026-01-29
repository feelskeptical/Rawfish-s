package com.ssafy.rawfishs.presentation.websocket.meeting.controller;

import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventDispatcher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

import java.security.Principal;


@Slf4j
@RequiredArgsConstructor
@Controller
public class MeetingSocketController {
    private final MeetingEventDispatcher dispatcher;

    @MessageMapping("/meetings/{meetingId}")
    public void handleMeetingEvent(MeetingDto.Request request, @DestinationVariable Long meetingId, Principal principal) {
        dispatcher.dispatch(request, meetingId, principal);
    }
}

