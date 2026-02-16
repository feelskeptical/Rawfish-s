package com.ssafy.rawfishs.application.agenda.service;

import com.ssafy.rawfishs.application.agenda.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.model.AgendaState;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.common.response.converter.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class AgendaService {
    public static final int FIRST_SORT_ORDER = 1;
    private final AgendaStateRepository agendaStateRepository;
    private final AgendaRepository agendaRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;
    private final SimpMessageSendingOperations messageTemplate;

    public void syncAgenda(MeetingDto.Request request, Long meetingId, String name) {
        // 현재 아젠다 상태 조회
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendaStates.stream()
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
        agendaStateRepository.saveAgenda(meetingId, agendaId, requestPayload.toAgendaState(agendaId));

        // 현재 아젠다 상태 조회
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendaStates.stream()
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
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendaStates.stream()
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
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendaStates.stream()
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
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        // 현재 아젠다 등록
        if (requestPayload.isChecked()) { // 체크한 경우
            updateCurrentAgenda(meetingId, requestPayload.agendaId());
        }

        // 응답 생성
        List<AgendasDto.AgendaDto> agendaDtos = agendaStates.stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        AgendasDto.Response responsePayload = AgendasDto.Response.of(agendaDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        // redis pub sub에 발행
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void createAgenda(List<CreateAgendaDto.Request> request, Long meetingId) {
        request.forEach((createAgendasDto)->{
            Long agendaId = agendaStateRepository.saveAgendas(meetingId, createAgendasDto.sortOrder());
            agendaStateRepository.saveAgenda(meetingId, agendaId, createAgendasDto.toAgendaState(agendaId));

            if (createAgendasDto.sortOrder() == FIRST_SORT_ORDER) { // 현재 아젠다 등록
                updateCurrentAgenda(meetingId, agendaId);
            }
        });
    }

    @Transactional(readOnly = true)
    public AgendasDto.Response getAllAgendas(Long meetingId, Long userId) {
        if (!meetingParticipantRepository.existsByUserIdAndMeetingId(userId, meetingId)) {
            throw new BusinessException(ErrorType.MEETING_ACCESS_DENIED);
        }

        List<AgendasDto.AgendaDto> agendas = agendaRepository.findAllByMeetingId(meetingId)
                .stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        return AgendasDto.Response.of(agendas);
    }

    private void updateCurrentAgenda(Long meetingId, Long agendaId) {
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        for (int i = 0; i < agendaStates.size() - 1; i++) {
            if (agendaStates.get(i).id().equals(agendaId)) {
                agendaStateRepository.saveCurrentAgenda(meetingId, agendaStates.get(i + 1).toMap());
                break;
            }
        }
    }
}
