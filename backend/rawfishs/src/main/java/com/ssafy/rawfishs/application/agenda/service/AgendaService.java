package com.ssafy.rawfishs.application.agenda.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_CHANNEL;

@RequiredArgsConstructor
@Service
public class AgendaService {
    private final AgendaRepository agendaRepository;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;

    public void syncAgenda(MeetingDto.Request request, Long userId) {
        Long meetingId = currentMeetingParticipantRepository.getCurrentMeetingIdByUserId(userId);
        List<AgendasDto.AgendaDto> agendasDto = agendaRepository.getAgendas(meetingId);
        AgendasDto.Response response =  AgendasDto.Response.of(agendasDto);
        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void addAgenda(MeetingDto.Request request, Long userId) {

    }

    public void updateAgenda(MeetingDto.Request request, Long userId) {

    }

    public void removeAgenda(MeetingDto.Request request, Long userId) {

    }

    public void checkAgenda(MeetingDto.Request request, Long userId) {

    }
}
