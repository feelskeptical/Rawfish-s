package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.application.meeting.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingSttRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.OffAgendaSubscriptionService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.SttSubscriptionService;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.HOST;
import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.PARTICIPANT;
import static com.ssafy.rawfishs.domain.user.type.UserType.USER;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingInfoService {
    private final MeetingStateRepository meetingStateRepository;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingQueueRepository meetingQueueRepository;
    private final AgendaStateRepository agendaStateRepository;
    private final MeetingSttRepository meetingSttRepository;

    private final SimpMessageSendingOperations messageTemplate;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;
    private final FileStorageClient fileStorageClient;
    private final JsonMapper jsonMapper;
    private final RestClient aiRestClient;

    private final UserRepository userRepository;
    private final MeetingRepository meetingRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final AgendaRepository agendaRepository;

    private final SttSubscriptionService sttSubscriptionService;
    private final OffAgendaSubscriptionService offAgendaSubscriptionService;

    public void syncMeetingParticipants(Long meetingId, MeetingDto.Request request, String username) {
        List<MeetingInfoDto.ParticipantInfo> meetingParticipants = meetingParticipantStateRepository.getMeetingParticipants(meetingId);

        MeetingParticipantsDto.Response payload = MeetingParticipantsDto.Response.of(meetingParticipants);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        log.info("payload={}", payload);

        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    public void syncMeetingInfo(Long meetingId, MeetingDto.Request request, String username) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));
        List<MeetingInfoDto.ParticipantInfo> meetingParticipants = meetingParticipantStateRepository.getMeetingParticipants(meetingId);
        List<AgendasDto.AgendaDto> agendas = agendaStateRepository.getAgendas(meetingId);

        MeetingInfoDto.Response responsePayload = MeetingInfoDto.Response.from(meeting, meetingParticipants, agendas);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    @Transactional
    public void leaveMeeting(Long meetingId, MeetingDto.Request request, Long userId) {
        String userType = meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, userId, "userType");

        //if(유저) db 저장
        if (USER.name().equals(userType)) {
            MeetingInfoDto.ParticipantInfo meetingParticipantInfo = meetingParticipantStateRepository.getMeetingParticipant(meetingId, userId);

            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

            Meeting meeting = meetingRepository.findById(meetingId)
                    .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

            MeetingParticipant meetingParticipant = meetingParticipantInfo.of(
                    PARTICIPANT,
                    user,
                    meeting
            );

            meetingParticipantRepository.save(meetingParticipant);
        }

        //레디스 삭제
        // 1. 발언 대기열 삭제
        if (meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            meetingQueueRepository.deleteMeetingQueue(meetingId, userId);
        }

        // 2. 회의 참가자 관련 삭제
        meetingParticipantStateRepository.deleteUserCurrentMeeting(userId);
        meetingParticipantStateRepository.deleteMeetingUser(meetingId, userId);
        meetingParticipantStateRepository.deleteMeetingParticipants(meetingId, userId);

        // 응답 구성
        List<MeetingInfoDto.ParticipantInfo> meetingParticipants = meetingParticipantStateRepository.getMeetingParticipants(meetingId);
        List<MeetingQueueDto.QueueUserDto> meetingQueueUsers = meetingQueueRepository.getMeetingQueueUsers(meetingId);

        MeetingLeaveDto.Response payload = MeetingLeaveDto.Response.of(meetingParticipants, meetingQueueUsers);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    // TODO: 비동기로 처리 수정
    @Transactional
    public void endMeeting(Long meetingId, MeetingDto.Request request) {
        /*
        저장
        - 안건, 참석자, stt 저장

        삭제
        - 참여콛, 발언 대기열, 안건, 회의 참가자, stt
        */
//        validateMeetingHost(meetingId, userId);

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        // 참여코드 삭제
        meetingStateRepository.deleteMeetingJoinCode(meeting.getJoinCode());

        // 발언 대기열 삭제
        meetingQueueRepository.deleteMeetingQueueInBatch(meetingId);

        // 안건 저장 및 삭제
        List<AgendasDto.AgendaDto> agendaStates = agendaStateRepository.getAgendas(meetingId);
        if (agendaStates == null) {
            agendaStates = List.of();
        }
        List<Agenda> agenda = agendaStates.stream()
                .map((agendaState) -> agendaState.toEntity(meeting))
                .toList();
        List<Agenda> agendas = agenda.isEmpty() ? List.of() : agendaRepository.saveAll(agenda); // TODO: 추후 배치 처리로 수정

        agendaStateRepository.deleteMeetingAgendaSequence(meetingId);
        agendaStates
                .forEach((agendaState) -> agendaStateRepository.deleteAgendas(meetingId, agendaState.id()));
        agendaStateRepository.deleteAgendasInBatch(meetingId);


        // 참석자 저장 및 삭제
        List<MeetingInfoDto.ParticipantInfo> meetingParticipantsState = meetingParticipantStateRepository.getMeetingParticipants(meetingId);
        List<MeetingParticipant> meetingParticipants = meetingParticipantsState.stream()
                .filter(meetingParticipantState ->
                        USER.equals(meetingParticipantState.userType())) // USER인 사용자만 필터링
                .map((meetingParticipantState) -> {
                    User user = userRepository.findById(meetingParticipantState.userId())
                            .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

                    meetingParticipantStateRepository.deleteUserCurrentMeeting(user.getId());
                    meetingParticipantStateRepository.deleteMeetingUser(meetingId, user.getId());

                    return meetingParticipantState.of(meetingParticipantState.participantType(), user, meeting); // 엔티티 생성
                })
                .toList();
        meetingParticipantRepository.saveAll(meetingParticipants);

        int participantCount = meetingParticipantStateRepository.getMeetingParticipantCount(meetingId);
        meetingParticipantStateRepository.deleteMeetingParticipantsInBatch(meetingId);

        // stt 저장 및 삭제
        List<SttMessagesDto.SttMessageDto> meetingSttHistory = meetingSttRepository.getMeetingSttHistory(meetingId);
        byte[] file = jsonMapper.writeValueAsBytes(meetingSttHistory);
        String scriptUrl = fileStorageClient.upload("scripts", file, "meeting" + meetingId);
        meetingSttRepository.deleteMeetingSttHistory(meetingId);

        // ai 서버에 리포트 요청
        requestAndSaveMeetingReport(meetingId, meeting, agendas);

        // redis stream 구독 해제
        sttSubscriptionService.unSubscribe(meetingId);
        offAgendaSubscriptionService.unSubscribe(meetingId);

        meetingStateRepository.deleteMeeting(meetingId);

        meeting.endMeeting(scriptUrl, false, LocalDateTime.now(), participantCount);


        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), null);
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    private void requestAndSaveMeetingReport(Long meetingId, Meeting meeting, List<Agenda> agendas) {
        MeetingReportDto.AiResponse response = aiRestClient.post()
                .uri("/meetings/{meetingId}/minutes", meetingId)
                .retrieve()
                .body(MeetingReportDto.AiResponse.class);

        if (response == null) {
            throw new BusinessException(ErrorType.AI_RESPONSE_EMPTY);
        }

        meeting.updateReport(response.summary(), response.keyDecisions());

        Map<Long, Agenda> agendaMap = new HashMap<>();
        for (Agenda agenda : agendas) {
            agendaMap.put(agenda.getId(), agenda);
        }

        if (response.actionItems() != null) {
            for (MeetingReportDto.AiActionItem item : response.actionItems()) {
                Agenda agenda = agendaMap.get(item.agendaId());
                if (agenda != null) {
                    agenda.updateActionItem(item.actionItem());
                }
            }
        }
    }
    private void validateMeetingHost(Long meetingId, Long userId) {
        String participantType = meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, userId, "participantType");
        if (!HOST.name().equals(participantType)) {
            throw new WebSocketException(ErrorType.MEETING_HOST_REQUIRED);
        }
    }
}
