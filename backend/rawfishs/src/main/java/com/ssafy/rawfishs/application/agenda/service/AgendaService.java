package com.ssafy.rawfishs.application.agenda.service;

import com.ssafy.rawfishs.application.agenda.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.CurrentAgendaRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;

@RequiredArgsConstructor
@Service
public class AgendaService {
    private final CurrentAgendaRepository currentAgendaRepository;
    private final AgendaRepository agendaRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;
    private final SimpMessageSendingOperations messageTemplate;

    public void syncAgenda(MeetingDto.Request request, Long meetingId, String name) {
        List<AgendasDto.AgendaDto> agendasDto = currentAgendaRepository.getAgendas(meetingId);
        AgendasDto.Response payload =  AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        messageTemplate.convertAndSendToUser(name, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    public void addAgenda(MeetingDto.Request request, Long meetingId) {
        CreateAgendaDto.Request requestPayload = jsonConverter.convert(request.payload(), CreateAgendaDto.Request.class);
        // agenda 목록에 먼저 저장해서 key 값을 얻는다.
        Long agendaId = currentAgendaRepository.saveAgendas(meetingId, requestPayload.sortOrder());
        // 해당 agenda에 대한 정보 저장
        currentAgendaRepository.saveAgenda(meetingId, agendaId, requestPayload.toMap());

        List<AgendasDto.AgendaDto> agendasDto = currentAgendaRepository.getAgendas(meetingId);
        AgendasDto.Response payload =  AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void updateAgenda(MeetingDto.Request request, Long meetingId) {
        UpdateAgendaDto.Request requestPayload = jsonConverter.convert(request.payload(), UpdateAgendaDto.Request.class);
        // 현재 안건의 특정 필드에 대해 수정
        currentAgendaRepository.updateAgenda(meetingId, requestPayload.agendaId(), "title",requestPayload.title());
        currentAgendaRepository.updateAgenda(meetingId, requestPayload.agendaId(), "estimatedMinutes", requestPayload.estimatedMinutes());

        List<AgendasDto.AgendaDto> agendasDto = currentAgendaRepository.getAgendas(meetingId);
        AgendasDto.Response responsePayload =  AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void removeAgenda(MeetingDto.Request request, Long meetingId) {
        DeleteAgendaDto.Request requestPayload = jsonConverter.convert(request.payload(), DeleteAgendaDto.Request.class);
        // 안건 목록에서 삭제
        currentAgendaRepository.deleteAgendas(meetingId, requestPayload.agendaId());
        // 안건 정보 삭제
        currentAgendaRepository.deleteAgenda(meetingId, requestPayload.agendaId());

        List<AgendasDto.AgendaDto> agendasDto = currentAgendaRepository.getAgendas(meetingId);
        AgendasDto.Response responsePayload =  AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void checkAgenda(MeetingDto.Request request, Long meetingId) {
        CheckAgendaDto.Request payload = jsonConverter.convert(request.payload(), CheckAgendaDto.Request.class);

        currentAgendaRepository.updateAgenda(meetingId, payload.agendaId(), "isChecked",payload.isChecked());

        List<AgendasDto.AgendaDto> agendasDto = currentAgendaRepository.getAgendas(meetingId);
        AgendasDto.Response responsePayload =  AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public CreateAgendasDto.Response registerAgendas(List<CreateAgendasDto.Request> requests, Long meetingId) {
        List<CreateAgendasDto.AgendaDto> agendas = new ArrayList<>();

        for (CreateAgendasDto.Request request : requests) {
            Long agendaId = currentAgendaRepository.saveAgendas(meetingId, request.sortOrder());
            currentAgendaRepository.saveAgenda(meetingId, agendaId, request.toMap(agendaId));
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

    public AgendasDto.Response getAgendas(Long meetingId, Long userId) {
        if (!meetingParticipantRepository.existsByUserIdAndMeetingId(userId, meetingId)) {
            throw new BusinessException(ErrorType.MEETING_ACCESS_DENIED);
        }

        List<AgendasDto.AgendaDto> agendas = agendaRepository.findAllByMeeting_IdOrderBySortOrderAsc(meetingId)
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
