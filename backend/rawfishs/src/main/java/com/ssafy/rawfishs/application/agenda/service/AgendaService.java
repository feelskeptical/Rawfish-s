package com.ssafy.rawfishs.application.agenda.service;

import com.ssafy.rawfishs.application.agenda.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class AgendaService {
    private final AgendaStateRepository agendaStateRepository;
    private final AgendaRepository agendaRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;
    private final SimpMessageSendingOperations messageTemplate;
    private final RedisOperator redisOperator;

    public void syncAgenda(MeetingDto.Request request, Long meetingId, String name) {
        List<AgendasDto.AgendaDto> agendasDto = agendaStateRepository.getAgendas(meetingId);
        AgendasDto.Response payload = AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        messageTemplate.convertAndSendToUser(name, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    public void addAgenda(MeetingDto.Request request, Long meetingId) {
        CreateAgendaDto.Request requestPayload = jsonConverter.convert(request.payload(), CreateAgendaDto.Request.class);
        // agenda 목록에 먼저 저장해서 key 값을 얻는다.
        Long agendaId = agendaStateRepository.saveAgendas(meetingId, requestPayload.sortOrder());
        // 해당 agenda에 대한 정보 저장
        agendaStateRepository.saveAgenda(meetingId, agendaId, requestPayload.toMap(agendaId.toString()));

        List<AgendasDto.AgendaDto> agendasDto = agendaStateRepository.getAgendas(meetingId);
        AgendasDto.Response payload = AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void updateAgenda(MeetingDto.Request request, Long meetingId) {
        UpdateAgendaDto.Request requestPayload = jsonConverter.convert(request.payload(), UpdateAgendaDto.Request.class);
        // 현재 안건의 특정 필드에 대해 수정
        agendaStateRepository.updateAgenda(meetingId, requestPayload.agendaId(), "title", requestPayload.title());
        agendaStateRepository.updateAgenda(meetingId, requestPayload.agendaId(), "estimatedMinutes", requestPayload.estimatedMinutes());

        List<AgendasDto.AgendaDto> agendasDto = agendaStateRepository.getAgendas(meetingId);
        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void removeAgenda(MeetingDto.Request request, Long meetingId) {
        DeleteAgendaDto.Request requestPayload = jsonConverter.convert(request.payload(), DeleteAgendaDto.Request.class);
        // 안건 목록에서 삭제
        agendaStateRepository.deleteAgendas(meetingId, requestPayload.agendaId());
        // 안건 정보 삭제
        agendaStateRepository.deleteAgenda(meetingId, requestPayload.agendaId());

        List<AgendasDto.AgendaDto> agendasDto = agendaStateRepository.getAgendas(meetingId);
        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void checkAgenda(MeetingDto.Request request, Long meetingId) {
        CheckAgendaDto.Request payload = jsonConverter.convert(request.payload(), CheckAgendaDto.Request.class);

        agendaStateRepository.updateAgenda(meetingId, payload.agendaId(), "isChecked", payload.isChecked());

        // 그 다음 안건을 현재 안건으로 세팅
        if (agendaStateRepository.existsMeetingAgenda(meetingId, payload.agendaId() + 1)) {
            AgendasDto.AgendaDto agenda = agendaStateRepository.getAgenda(meetingId, payload.agendaId() + 1);
            saveCurrentAgenda(meetingId, agenda.title(), agenda.id().toString());
        }

        List<AgendasDto.AgendaDto> agendasDto = agendaStateRepository.getAgendas(meetingId);
        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendasDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public CreateAgendasDto.Response saveAgendas(List<CreateAgendasDto.Request> requests, Long meetingId) {
        List<CreateAgendasDto.AgendaDto> agendas = new ArrayList<>();

        for (CreateAgendasDto.Request request : requests) {
            Long agendaId = agendaStateRepository.saveAgendas(meetingId, request.sortOrder());
            agendaStateRepository.saveAgenda(meetingId, agendaId, request.toMap(agendaId));

            if (request.sortOrder() == 1) {
                saveCurrentAgenda(meetingId, request.title(), agendaId.toString());
            }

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

    private void saveCurrentAgenda(Long meetingId, String title, String id) {
        agendaStateRepository.saveCurrentAgenda(meetingId, Map.of(
                "id", id,
                "agenda", title,
                "checkedAt", LocalDateTime.now().toString()
        ));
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
