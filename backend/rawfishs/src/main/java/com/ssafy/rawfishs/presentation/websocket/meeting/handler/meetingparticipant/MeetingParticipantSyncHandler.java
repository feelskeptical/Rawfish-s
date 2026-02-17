package com.ssafy.rawfishs.presentation.websocket.meeting.handler.meetingparticipant;

import com.ssafy.rawfishs.application.meeting.service.MeetingParticipantService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.MEETING_PARTICIPANTS_SYNC;

@RequiredArgsConstructor
@Component
public class MeetingParticipantSyncHandler implements MeetingEventHandler {
    private final MeetingParticipantService meetingParticipantService;

    @Override
    public MeetingEventType getEventType() {
        return MEETING_PARTICIPANTS_SYNC;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingParticipantService.syncMeetingParticipants(meetingId, request, principal.getName());
    }
}
