package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingInfoDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingReportDto;
import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingSttRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.OffAgendaSubscriptionService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.SttSubscriptionService;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.domain.user.type.UserType.USER;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingEndService {
    private final MeetingStateRepository meetingStateRepository;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingQueueRepository meetingQueueRepository;
    private final AgendaStateRepository agendaStateRepository;
    private final MeetingSttRepository meetingSttRepository;
    private final FileStorageClient fileStorageClient;
    private final ObjectMapper objectMapper;
    private final RestClient aiRestClient;

    private final UserRepository userRepository;
    private final MeetingRepository meetingRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final AgendaRepository agendaRepository;

    private final SttSubscriptionService sttSubscriptionService;
    private final OffAgendaSubscriptionService offAgendaSubscriptionService;

    @Async("taskExecutor")
    @Transactional
    public void processEndMeetingAsync(Long meetingId) {
        /*
        순서가 중요!
        1. 안건 DB 저장 (Redis 데이터 유지)
        2. AI 서버 리포트 요청 (Redis의 current-agenda, stt:stream 읽음)
        3. Redis 데이터 삭제
        4. 나머지 정리 작업
        */
        log.info("[비동기] 회의 종료 처리 시작: meetingId={}", meetingId);

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        // 1. 안건 저장 (Redis -> DB) - AI 서버가 agendaId로 참조할 수 있도록
        List<AgendasDto.AgendaDto> agendaStates = agendaStateRepository.getAgendas(meetingId);
        if (agendaStates == null) {
            agendaStates = List.of();
        }
        List<Agenda> agenda = agendaStates.stream()
                .map((agendaState) -> agendaState.toEntity(meeting))
                .toList();
        List<Agenda> agendas = agenda.isEmpty() ? List.of() : agendaRepository.saveAll(agenda);

        // 2. AI 서버에 리포트 요청 (Redis 데이터가 아직 있는 상태에서 실행!)
        requestAndSaveMeetingReport(meetingId, meeting, agendas);

        // 3. 참여코드 삭제
        meetingStateRepository.deleteMeetingJoinCode(meeting.getJoinCode());

        // 4. 발언 대기열 삭제
        meetingQueueRepository.deleteMeetingQueueInBatch(meetingId);

        // 5. 안건 Redis 삭제
        agendaStateRepository.deleteMeetingAgendaSequence(meetingId);
        agendaStates
                .forEach((agendaState) -> agendaStateRepository.deleteAgendas(meetingId, agendaState.id()));
        agendaStateRepository.deleteAgendasInBatch(meetingId);

        // 7. stt 저장 및 삭제
        List<SttMessagesDto.SttMessageDto> meetingSttHistory = meetingSttRepository.getMeetingSttHistory(meetingId);
        byte[] file = objectMapper.writeValueAsBytes(meetingSttHistory);
        String scriptUrl = fileStorageClient.upload("scripts", file, "meeting" + meetingId);
//        meetingSttRepository.deleteMeetingSttHistory(meetingId);

        // 6. 참석자 저장 및 삭제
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


        // 8. redis stream 구독 해제
        sttSubscriptionService.unsubscribe(meetingId);
        offAgendaSubscriptionService.unsubscribe(meetingId);

        // 9. 회의 상태 삭제
        meetingStateRepository.deleteMeeting(meetingId);

        // 10. 회의 종료 처리
        meeting.endMeeting(scriptUrl, false, LocalDateTime.now(), participantCount);

        log.info("[비동기] 회의 종료 처리 완료: meetingId={}", meetingId);
    }

    private void requestAndSaveMeetingReport(Long meetingId, Meeting meeting, List<Agenda> agendas) {
        try {
            log.info("[AI 리포트] 요청 시작: meetingId={}", meetingId);
            MeetingReportDto.AiResponse response = aiRestClient.post()
                    .uri("/meetings/{meetingId}/minutes", meetingId)
                    .retrieve()
                    .body(MeetingReportDto.AiResponse.class);

            if (response == null) {
                log.warn("AI 서버 응답이 비어있습니다. meetingId={}", meetingId);
                return;
            }

            log.info("[AI 리포트] 응답 수신: meetingId={}, summary?={}, keyDecisions?={}, agendaSummaries={}, actionItems={}",
                    meetingId,
                    response.summary() != null,
                    response.keyDecisions() != null,
                    response.agendaSummaries() == null ? null : response.agendaSummaries().size(),
                    response.actionItems() == null ? null : response.actionItems().size()
            );

            meeting.updateReport(response.summary(), response.keyDecisions());

            Map<Integer, Agenda> agendaMap = new HashMap<>();
            for (Agenda agenda : agendas) {
                if (agenda.getMeeting() == null || agenda.getMeeting().getId() == null) {
                    continue;
                }
                if (!meetingId.equals(agenda.getMeeting().getId())) {
                    continue;
                }
                Integer redisAgendaId = agenda.getRedisAgendaId();
                if (redisAgendaId != null) {
                    agendaMap.put(redisAgendaId, agenda);
                }
            }
            log.info("[AI 리포트] agendaMap keys={}", agendaMap.keySet());

            if (response.agendaSummaries() != null) {
                log.info("[AI 리포트] agendaSummaries keys={}",
                        response.agendaSummaries().stream()
                                .map(MeetingReportDto.AiAgendaSummary::agendaKey)
                                .toList()
                );
                for (MeetingReportDto.AiAgendaSummary item : response.agendaSummaries()) {
                    Integer agendaKey = item.agendaKey() == null ? null : item.agendaKey().intValue();
                    Agenda agenda = agendaKey == null ? null : agendaMap.get(agendaKey);
                    log.info("[AI 리포트] agendaSummary: agendaKey={}, matched={}, summaryNull={}",
                            item.agendaKey(),
                            agenda != null,
                            item.summary() == null
                    );
                    if (agenda != null) {
                        agenda.updateSummary(item.summary());
                    }
                }
            }

            if (response.actionItems() != null) {
                log.info("[AI 리포트] actionItems keys={}",
                        response.actionItems().stream()
                                .map(MeetingReportDto.AiActionItem::agendaKey)
                                .toList()
                );
                for (MeetingReportDto.AiActionItem item : response.actionItems()) {
                    Integer agendaKey = item.agendaKey() == null ? null : item.agendaKey().intValue();
                    Agenda agenda = agendaKey == null ? null : agendaMap.get(agendaKey);
                    log.info("[AI 리포트] actionItem: agendaKey={}, matched={}, actionItemNull={}",
                            item.agendaKey(),
                            agenda != null,
                            item.actionItem() == null
                    );
                    if (agenda != null) {
                        agenda.updateActionItem(item.actionItem());
                    }
                }
            }

            log.info("AI 리포트 생성 완료: meetingId={}", meetingId);
        } catch (HttpClientErrorException.NotFound e) {
            log.warn("AI 서버에서 회의 데이터를 찾을 수 없습니다. meetingId={}, message={}", 
                    meetingId, e.getMessage());
        } catch (Exception e) {
            log.error("AI 리포트 생성 중 오류 발생. meetingId={}", meetingId, e);
        }
    }
}
