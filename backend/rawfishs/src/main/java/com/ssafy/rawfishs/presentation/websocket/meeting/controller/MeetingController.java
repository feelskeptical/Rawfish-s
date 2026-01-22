package com.ssafy.rawfishs.presentation.websocket.meeting.controller;

import com.ssafy.rawfishs.application.meeting.service.MeetingQueueService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.security.Principal;


@Slf4j
@RequiredArgsConstructor
@Controller
public class MeetingController {
    private final MeetingQueueService meetingQueueService;

    @MessageMapping("/meetings")
    public void handleEvent(MeetingDto.Request request, Principal principal) {
        Long userId = extractUserId(principal);

        switch (request.eventType()) {
            case ENQUEUE:
                meetingQueueService.enqueue(request, userId);
                break;
            case DEQUEUE:
                meetingQueueService.dequeue(request, userId);
                break;
            case GET_QUEUE:
                meetingQueueService.getQueue(request, userId);
        }
    }

    private Long extractUserId(Principal principal) {
        Authentication authentication = (Authentication)principal;
        CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
        return userDetails.getUserId();
    }
}

