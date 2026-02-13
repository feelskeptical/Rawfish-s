package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.application.meeting.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.model.AgendaState;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.model.MeetingQueueState;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.IntStream;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.HOST;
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

    private final SimpMessageSendingOperations messageTemplate;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;

    private final UserRepository userRepository;
    private final MeetingRepository meetingRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;

    private final MeetingEndService meetingEndService;

    public void syncMeetingParticipants(Long meetingId, MeetingDto.Request request, String username) {
        List<MeetingParticipantState> meetingParticipantStates = meetingParticipantStateRepository.findAll(meetingId);

        List<MeetingParticipantsDto.ParticipantInfo> participantInfos = meetingParticipantStates.stream()
                .map(MeetingParticipantsDto.ParticipantInfo::from)
                .toList();

        MeetingParticipantsDto.Response payload = MeetingParticipantsDto.Response.of(participantInfos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    @Transactional(readOnly = true)
    public void syncMeetingInfo(Long meetingId, MeetingDto.Request request, String username) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        // 회의 참여자 목록
        List<MeetingParticipantState> meetingParticipantStates = meetingParticipantStateRepository.findAll(meetingId);

        List<MeetingParticipantsDto.ParticipantInfo> participantInfos = meetingParticipantStates.stream()
                .map(MeetingParticipantsDto.ParticipantInfo::from)
                .toList();

        // 아젠다 목록
        List<AgendaState> agendaStates = agendaStateRepository.findAll(meetingId);

        List<AgendasDto.AgendaDto> agendaDtos = agendaStates.stream()
                .map(AgendasDto.AgendaDto::from)
                .toList();

        // 안건 시작 시간, 예상 종료 시간
        MeetingInfoDto.AgendaSchedule schedule = calculateAgendaSchedule(meeting, agendaStates);

        MeetingInfoDto.Response responsePayload = MeetingInfoDto.Response.from(meeting, participantInfos, agendaDtos, schedule);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    @Transactional
    public void leaveMeeting(Long meetingId, MeetingDto.Request request, Long userId) {
        MeetingParticipantState meetingParticipantState = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, userId)
                .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

        // 인증한 사용자인 경우, 참석자 정보 db에 저장
        if (USER == meetingParticipantState.userType()) {
            saveMeetingParticipant(meetingId, userId, meetingParticipantState);
        }

        //레디스 데이터 삭제
        // 1. 발언 대기열 삭제
        if (meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            meetingQueueRepository.deleteMeetingQueue(meetingId, userId);
        }

        // 2. 회의 참가자 관련 정보 삭제
        deleteMeetingParticipantState(meetingId, userId);

        // 응답 구성
        // 1. 회의 참여자 상태
        List<MeetingParticipantState> meetingParticipantStates = meetingParticipantStateRepository.findAll(meetingId);
        List<MeetingParticipantsDto.ParticipantInfo> meetingParticipants = meetingParticipantStates.stream()
                .map(MeetingParticipantsDto.ParticipantInfo::from)
                .toList();

        // 2. 현재 발언 대기열 상태
        List<MeetingQueueState> meetingQueueStates = meetingQueueRepository.findAll(meetingId);
        List<MeetingQueueDto.QueueUserDto> meetingQueueUsers = toQueueUserDto(meetingId, meetingQueueStates);

        MeetingLeaveDto.Response payload = MeetingLeaveDto.Response.of(meetingParticipants, meetingQueueUsers);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void endMeeting(Long meetingId, MeetingDto.Request request) {
        validateMeetingHost(meetingId, null);
        // 즉시 응답 전송
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), null);

        try {
            pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
        } catch (Exception e) {
            log.warn("회의 종료 이벤트 발행 실패. meetingId={}, message={}", meetingId, e.getMessage());
        }

        // 나머지 작업은 비동기로 처리 (별도 서비스 호출로 프록시를 거침)
        meetingEndService.processEndMeetingAsync(meetingId);
    }

    private MeetingInfoDto.AgendaSchedule calculateAgendaSchedule(Meeting meeting, List<AgendaState> agendaStates) {
        LocalDateTime startDateTime = meeting.getCreatedAt();

        int totalEstimatedMinutes = agendaStates.stream()
                .mapToInt(AgendaState::estimatedMinutes)
                .sum();

        LocalDateTime estimatedEndDateTime = startDateTime.plusMinutes(totalEstimatedMinutes);

        return MeetingInfoDto.AgendaSchedule.of(startDateTime, estimatedEndDateTime, estimatedEndDateTime);
    }

    private void deleteMeetingParticipantState(Long meetingId, Long userId) {
        meetingParticipantStateRepository.deleteUserCurrentMeeting(userId);
        meetingParticipantStateRepository.deleteMeetingUser(meetingId, userId);
        meetingParticipantStateRepository.deleteMeetingParticipants(meetingId, userId);
    }

    private void saveMeetingParticipant(Long meetingId, Long userId, MeetingParticipantState meetingParticipantState) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        MeetingParticipant meetingParticipant = meetingParticipantState.toEntity(user, meeting);

        meetingParticipantRepository.save(meetingParticipant);
    }

    private List<MeetingQueueDto.QueueUserDto> toQueueUserDto(Long meetingId, List<MeetingQueueState> meetingQueueStates) {
        return IntStream.range(0, meetingQueueStates.size())
                .mapToObj(i -> {
                    MeetingQueueState meetingQueueState = meetingQueueStates.get(i);
                    MeetingParticipantState meetingParticipantState = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, meetingQueueState.userId())
                            .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

                    return MeetingQueueDto.QueueUserDto.of(
                            meetingParticipantState.nickname(),
                            i + 1,
                            meetingQueueState.currentTimeMillis()
                    );
                })
                .toList();
    }

    private void validateMeetingHost(Long meetingId, Long userId) {
        MeetingParticipantState meetingParticipantState = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, userId)
                .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

        if (HOST != meetingParticipantState.participantType()) {
            throw new WebSocketException(ErrorType.MEETING_HOST_REQUIRED);
        }
    }
}
