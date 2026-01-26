package com.ssafy.rawfishs.application.agenda.service;

import com.ssafy.rawfishs.application.agenda.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaJpaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_CHANNEL;

@RequiredArgsConstructor
@Service
public class AgendaService {
    private final AgendaRepository agendaRepository;
    private final AgendaJpaRepository agendaJpaRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;

    public void syncAgenda(Long meetingId) {
        List<AgendasDto.AgendaDto> agendasDto = agendaRepository.getAgendas(meetingId);
        AgendasDto.Response response =  AgendasDto.Response.of(agendasDto);
        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void addAgenda(MeetingDto.Request request, Long meetingId) {
        CreateAgendaDto.Request payload = jsonConverter.convert(request.payload(), CreateAgendaDto.Request.class);
        // agenda 목록에 먼저 저장해서 key 값을 얻는다.
        Long agendaId = agendaRepository.saveAgendas(meetingId, payload.sortOrder());
        // 해당 agenda에 대한 정보 저장
        agendaRepository.saveAgenda(meetingId, agendaId, payload.toMap());
        CreateAgendaDto.Response response = CreateAgendaDto.Response.of(agendaId);
        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void updateAgenda(MeetingDto.Request request, Long meetingId) {
        UpdateAgendaDto.Request payload = jsonConverter.convert(request.payload(), UpdateAgendaDto.Request.class);
        // 현재 안건의 특정 필드에 대해 수정
        agendaRepository.updateAgenda(meetingId, payload.agendaId(), "title",payload.title());
        agendaRepository.updateAgenda(meetingId, payload.agendaId(), "estimatedMinutes", payload.estimatedMinutes());

        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), null);
        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void removeAgenda(MeetingDto.Request request, Long meetingId) {
        DeleteAgendaDto.Request payload = jsonConverter.convert(request.payload(), DeleteAgendaDto.Request.class);
        // 안건 목록에서 삭제
        agendaRepository.deleteAgendas(meetingId, payload.agendaId());
        // 안건 정보 삭제
        agendaRepository.deleteAgenda(meetingId, payload.agendaId());

        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), null);
        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void checkAgenda(MeetingDto.Request request, Long meetingId) {
        CheckAgendaDto.Request payload = jsonConverter.convert(request.payload(), CheckAgendaDto.Request.class);

        agendaRepository.updateAgenda(meetingId, payload.agendaId(), "isChecked",payload.isChecked());

        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), null);
        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public CreateAgendasDto.Response registerAgendas(List<CreateAgendasDto.Request> requests, Long meetingId) {
        List<CreateAgendasDto.AgendaDto> agendas = new ArrayList<>();

        for (CreateAgendasDto.Request request : requests) {
            Long agendaId = agendaRepository.saveAgendas(meetingId, request.sortOrder());
            agendaRepository.saveAgenda(meetingId, agendaId, request.toMap(agendaId));
            agendas.add(CreateAgendasDto.AgendaDto.of(
                    agendaId,
                    request.title(),
                    false,
                    request.sortOrder(),
                    request.estimatedMinutes()
            ));
        }

        return CreateAgendasDto.Response.of(agendas);
    }

    public AgendasDto.Response getAgendasFromDb(Long meetingId, Long userId) {
        if (!meetingParticipantRepository.existsByUserIdAndMeetingId(userId, meetingId)) {
            throw new BusinessException(ErrorType.MEETING_ACCESS_DENIED);
        }

        List<AgendasDto.AgendaDto> agendas = agendaJpaRepository.findAllByMeeting_IdOrderBySortOrderAsc(meetingId)
                .stream()
                .map(agenda -> AgendasDto.AgendaDto.of(
                        agenda.getId(),
                        agenda.getTitle(),
                        agenda.isChecked(),
                        agenda.getSortOrder(),
                        agenda.getEstimatedMinutes()
                ))
                .toList();

        return AgendasDto.Response.of(agendas);
    }
}
