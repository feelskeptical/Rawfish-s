package com.ssafy.rawfishs.presentation.websocket.meeting.handler.agenda;

import com.ssafy.rawfishs.application.agenda.service.AgendaService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.AGENDA_UPDATE;

@RequiredArgsConstructor
@Component
public class AgendaUpdateHandler implements MeetingEventHandler {
    private final AgendaService agendaService;

    @Override
    public MeetingEventType getEventType() {
        return AGENDA_UPDATE;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        agendaService.updateAgenda(request, meetingId);
    }
}
