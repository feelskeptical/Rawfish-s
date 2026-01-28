package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingInfoDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingLeaveDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingParticipantsDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingQueueDto;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.PARTICIPANT;
import static com.ssafy.rawfishs.domain.user.type.UserType.USER;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingInfoService {
    private final MeetingRepository meetingRepository;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final MeetingQueueRepository meetingQueueRepository;
    private final AgendaRepository agendaRepository;
    private final UserRepository userRepository;
    private final SimpMessageSendingOperations messageTemplate;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;

    public void syncMeetingInfo(Long meetingId, MeetingDto.Request request, String username) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));
        List<MeetingInfoDto.ParticipantInfo> meetingParticipants = currentMeetingParticipantRepository.getMeetingParticipants(meetingId);
        List<AgendasDto.AgendaDto> agendas = agendaRepository.getAgendas(meetingId);

        MeetingInfoDto.Response responsePayload = MeetingInfoDto.Response.from(meeting, meetingParticipants, agendas);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);
        
        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    public void leaveMeeting(Long meetingId, MeetingDto.Request request, Long userId) {
        String userType = currentMeetingParticipantRepository.getMeetingParticipantInfo(meetingId, userId, "userType");

        //if(유저) db 저장
        if (USER.name().equals(userType)) {
            MeetingInfoDto.ParticipantInfo meetingParticipantInfo = currentMeetingParticipantRepository.getMeetingParticipant(meetingId, userId);

            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

            Meeting meeting = meetingRepository.findById(meetingId)
                    .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

            MeetingParticipant meetingParticipant = meetingParticipantInfo.of(
                    PARTICIPANT,
                    meetingParticipantInfo.nickname(),
                    user,
                    meeting
            );

            meetingParticipantRepository.save(meetingParticipant);
        }

        //레디스 삭제
        // 1. 발언 대기열 삭제
        if (meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            meetingQueueRepository.deleteMeetingQueue(meetingId,userId);
        }

        // 2. 회의 참가자 관련 삭제
        currentMeetingParticipantRepository.deleteUserCurrentMeeting(userId);
        currentMeetingParticipantRepository.deleteMeetingUser(meetingId, userId);
        currentMeetingParticipantRepository.deleteMeetingParticipants(meetingId,userId);

        // 응답 구성
        List<MeetingInfoDto.ParticipantInfo> meetingParticipants = currentMeetingParticipantRepository.getMeetingParticipants(meetingId);
        List<MeetingQueueDto.QueueUserDto> meetingQueueUsers = meetingQueueRepository.getMeetingQueueUsers(meetingId);

        MeetingLeaveDto.Response payload = MeetingLeaveDto.Response.of(meetingParticipants, meetingQueueUsers);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void syncMeetingParticipants(Long meetingId, MeetingDto.Request request, String username) {
        List<MeetingInfoDto.ParticipantInfo> meetingParticipants = currentMeetingParticipantRepository.getMeetingParticipants(meetingId);

        MeetingParticipantsDto.Response payload = MeetingParticipantsDto.Response.of(meetingParticipants);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        log.info("payload={}", payload);

        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }
}
