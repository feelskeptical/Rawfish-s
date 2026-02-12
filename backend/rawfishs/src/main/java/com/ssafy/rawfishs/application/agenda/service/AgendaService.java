package com.ssafy.rawfishs.application.agenda.service;

import com.ssafy.rawfishs.application.agenda.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.model.Agenda;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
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

    public void syncAgenda(MeetingDto.Request request, Long meetingId, String name) {
        // 현재 아젠다 상태 조회
        List<Agenda> agendas = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendas.stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        AgendasDto.Response payload = AgendasDto.Response.of(agendaDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        // redis pub sub에 발행
        messageTemplate.convertAndSendToUser(name, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    public void addAgenda(MeetingDto.Request request, Long meetingId) {
        CreateAgendaDto.Request requestPayload = jsonConverter.deserialize(request.payload(), CreateAgendaDto.Request.class);

        // 아젠다 id를 얻고 아젠다 목록에 저장
        Long agendaId = agendaStateRepository.saveAgendas(meetingId, requestPayload.sortOrder());

        // 해당 아젠다에 대한 상세 정보 저장
        agendaStateRepository.saveAgenda(meetingId, agendaId, requestPayload.toMap(agendaId.toString()));

        // 현재 아젠다 상태 조회
        List<Agenda> agendas = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendas.stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendaDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        // redis pub sub에 발행
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void updateAgenda(MeetingDto.Request request, Long meetingId) {
        UpdateAgendaDto.Request requestPayload = jsonConverter.deserialize(request.payload(), UpdateAgendaDto.Request.class);

        // 아젠다 정보 수정
        agendaStateRepository.updateAgenda(meetingId, requestPayload.agendaId(), requestPayload.title(), requestPayload.estimatedMinutes());

        // 현재 아젠다 상태 조회
        List<Agenda> agendas = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendas.stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendaDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        // redis pub sub에 발행
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void removeAgenda(MeetingDto.Request request, Long meetingId) {
        DeleteAgendaDto.Request requestPayload = jsonConverter.deserialize(request.payload(), DeleteAgendaDto.Request.class);

        // 아젠다 목록에서 삭제
        agendaStateRepository.deleteAgendas(meetingId, requestPayload.agendaId());

        // 아젠다 정보 삭제
        agendaStateRepository.deleteAgenda(meetingId, requestPayload.agendaId());

        // 현재 아젠다 상태 조회
        List<Agenda> agendas = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendas.stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendaDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        // redis pub sub에 발행
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void checkAgenda(MeetingDto.Request request, Long meetingId) {
        CheckAgendaDto.Request requestPayload = jsonConverter.deserialize(request.payload(), CheckAgendaDto.Request.class);

        // 아젠다 체크 상태 수정
        agendaStateRepository.updateAgendaCheck(meetingId, requestPayload.agendaId(), requestPayload.isChecked());

        // 현재 아젠다 상태 조회
        List<Agenda> agendas = agendaStateRepository.findAll(meetingId);

        // 현재 안건 세팅
        updateCurrentAgenda(meetingId, requestPayload, agendas);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendas.stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendaDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        // redis pub sub에 발행
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    private void updateCurrentAgenda(Long meetingId, CheckAgendaDto.Request requestPayload, List<Agenda> agendas) {
        if (requestPayload.isChecked()) { // 체크한 경우
            for (int i = 0; i < agendas.size() - 1; i++) {
                if (agendas.get(i).id().equals(requestPayload.agendaId())) {
                    agendaStateRepository.saveCurrentAgenda(meetingId, agendas.get(i + 1).toMap());
                    break;
                }
            }
        }
    }


    public CreateAgendasDto.Response saveAgendas(List<CreateAgendasDto.Request> requests, Long meetingId) {
        List<CreateAgendasDto.AgendaDto> agendas = new ArrayList<>();

        for (CreateAgendasDto.Request request : requests) {
            Long agendaId = agendaStateRepository.saveAgendas(meetingId, request.sortOrder());
            agendaStateRepository.saveAgenda(meetingId, agendaId, request.toMap(agendaId));

            if (request.sortOrder() == 1) {
                updateCurrentAgenda(meetingId, request.title(), agendaId.toString());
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

    private void updateCurrentAgenda(Long meetingId, String title, String id) {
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
