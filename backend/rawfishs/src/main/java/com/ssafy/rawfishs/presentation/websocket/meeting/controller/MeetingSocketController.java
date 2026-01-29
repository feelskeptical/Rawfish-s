package com.ssafy.rawfishs.presentation.websocket.meeting.controller;

import com.ssafy.rawfishs.application.agenda.service.AgendaService;
import com.ssafy.rawfishs.application.meeting.service.MeetingInfoService;
import com.ssafy.rawfishs.application.meeting.service.MeetingQueueService;
import com.ssafy.rawfishs.application.meeting.service.MeetingSttService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.security.Principal;


@Slf4j
@RequiredArgsConstructor
@Controller
public class MeetingSocketController {
    private final MeetingQueueService meetingQueueService;
    private final AgendaService agendaService;
    private final MeetingSttService meetingSttService;
    private final MeetingInfoService meetingInfoService;

    @MessageMapping("/meetings/{meetingId}")
    public void handlePublicEvent(MeetingDto.Request request, @DestinationVariable Long meetingId, Principal principal) {
        Long userId = extractUserId(principal);

        switch (request.eventType()) {
            case MEETING_INFO_SYNC:
                meetingInfoService.syncMeetingInfo(meetingId, request, principal.getName());
                break;
            case MEETING_PARTICIPANTS_SYNC:
                meetingInfoService.syncMeetingParticipants(meetingId, request, principal.getName());
                break;
            case MEETING_LEAVE:
                meetingInfoService.leaveMeeting(meetingId, request,userId);
                break;
            case MEETING_END:
                meetingInfoService.endMeeting(meetingId, request, userId);
                break;

            case QUEUE_ADD:
                meetingQueueService.addQueue(request, meetingId, userId);
                break;
            case QUEUE_REMOVE:
                meetingQueueService.removeQueue(request, meetingId, userId);
                break;
            case QUEUE_SYNC:
                meetingQueueService.syncQueue(request, meetingId,principal.getName());
                break;

            case AGENDA_ADD:
                agendaService.addAgenda(request, meetingId);
                break;
            case AGENDA_UPDATE:
                agendaService.updateAgenda(request, meetingId);
                break;
            case AGENDA_REMOVE:
                agendaService.removeAgenda(request, meetingId);
                break;
            case AGENDA_CHECK:
                agendaService.checkAgenda(request, meetingId);
                break;
            case AGENDA_SYNC:
                agendaService.syncAgenda(request, meetingId, principal.getName());
                break;

            case STT_SYNC:
                meetingSttService.syncSTT(request, meetingId, principal.getName());
                break;
        }
    }

    private Long extractUserId(Principal principal) {
        Authentication authentication = (Authentication)principal;
        CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
        return userDetails.getUserId();
    }
}

