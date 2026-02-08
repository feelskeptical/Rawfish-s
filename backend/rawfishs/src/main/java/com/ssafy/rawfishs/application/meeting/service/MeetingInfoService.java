package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.application.meeting.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.util.List;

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

    private final SimpMessageSendingOperations messageTemplate;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;

    private final UserRepository userRepository;
    private final MeetingRepository meetingRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;

    private final MeetingEndService meetingEndService;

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
        
        try {
            pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
        } catch (Exception e) {
            log.warn("회의 나가기 이벤트 발행 실패. meetingId={}, userId={}, message={}", 
                    meetingId, userId, e.getMessage());
        }
    }

    public void endMeeting(Long meetingId, MeetingDto.Request request) {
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
    private void validateMeetingHost(Long meetingId, Long userId) {
        String participantType = meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, userId, "participantType");
        if (!HOST.name().equals(participantType)) {
            throw new WebSocketException(ErrorType.MEETING_HOST_REQUIRED);
        }
    }
}
