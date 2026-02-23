package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.service.AgendaService;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.agenda.model.AgendaState;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingSttRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.OffAgendaSubscriptionService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.SttSubscriptionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingEndService {
    private final MeetingSttService meetingSttService;
    private final AiMeetingReportService aiMeetingReportService;
    private final AgendaService agendaService;
    private final MeetingParticipantService meetingParticipantService;
    private final MeetingStateRepository meetingStateRepository;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingQueueRepository meetingQueueRepository;
    private final AgendaStateRepository agendaStateRepository;
    private final MeetingSttRepository meetingSttRepository;
    private final MeetingRepository meetingRepository;
    private final AgendaRepository agendaRepository;
    private final SttSubscriptionService sttSubscriptionService;
    private final OffAgendaSubscriptionService offAgendaSubscriptionService;

    @Async("taskExecutor")
    @Transactional
    public void processEndMeetingAsync(Long meetingId) {
        /**
         * 순서가 중요!
         *         1. 안건 DB 저장 (Redis 데이터 유지)
         *         2. AI 서버 리포트 요청 (Redis의 current-agenda, stt:stream 읽음)
         *         3. Redis 데이터 삭제
         *         4. 나머지 정리 작업
         **/

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        // 1. 안건 저장 - AI 서버가 agendaId로 참조할 수 있도록 데이터 삭제는 추후에
        Map<Long, Agenda> agendaMap = getAgendaMap(meetingId, meeting);

        // 2. AI 서버에 리포트 요청 (Redis 데이터가 아직 있는 상태에서 실행)
        aiMeetingReportService.requestAndApplyMeetingReport(agendaMap, meeting);

        // 3. 참여코드 삭제
        meetingStateRepository.deleteMeetingJoinCode(meeting.getJoinCode());

        // 4. 발언 대기열 삭제
        meetingQueueRepository.deleteMeetingQueue(meetingId);

        // 5. 안건 저장 및 삭제
        agendaRepository.saveAll(agendaMap.values());
        agendaService.cleanupAgenda(meetingId);

        // 6. stt 저장 및 삭제
        meetingSttService.saveMeetingScripts(meeting);
        meetingSttRepository.deleteMeetingSttHistory(meeting.getId());

        // 7. 참석자 저장 및 삭제
        meetingParticipantService.saveMeetingParticipantsImproved(meeting);
        meetingParticipantService.cleanupParticipantStates(meetingId);

        // 8. redis stream 구독 해제
        sttSubscriptionService.unsubscribe(meetingId);
        offAgendaSubscriptionService.unsubscribe(meetingId);

        // 9. 진행중인 회의 목록에서 삭제
        meetingStateRepository.deleteActiveMeeting(meetingId);

        // 10. 총 참여자수 업데이트
        int participantCount = meetingParticipantStateRepository.getMeetingParticipantCount(meetingId);
        meeting.updateParticipantCount(participantCount);
        meetingParticipantStateRepository.deleteMeetingParticipantCount(meetingId);

        // 11. 회의 종료 처리
        meeting.endMeeting(false, LocalDateTime.now());
    }

    private Map<Long, Agenda> getAgendaMap(Long meetingId, Meeting meeting) {
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        // <redis 전용 안건 id, 안건 엔티티>
        return agendaStates.stream()
                .collect(Collectors.toMap(
                        AgendaState::id,
                        agendaState -> agendaState.toEntity(meeting)
                ));
    }
}
