package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingQueueDto;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingQueueService {
    private final MeetingQueueRepository meetingQueueRepository;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;

    public void addQueue(MeetingDto.Request request, Long userId) {
        // 현재 사용자가 참여중인 미팅 id 조회
        Long meetingId = currentMeetingParticipantRepository.getCurrentMeetingIdByUserId(userId);
        // 이미 큐에 있는 참가자인지 확인
        if (meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            throw new WebSocketException(ErrorType.ALREADY_JOINED_QUEUE);
        }
        // 큐에 저장
        meetingQueueRepository.saveMeetingQueue(meetingId, userId);
        // 현재 큐 상태 조회하여 응답 생성
        List<MeetingQueueDto.QueueUserDto> queueUserDto = meetingQueueRepository.getMeetingQueueUsers(meetingId);
        MeetingQueueDto.Response payload = MeetingQueueDto.Response.of(queueUserDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void removeQueue(MeetingDto.Request request, Long userId) {
        // 레디스에서 현재 사용자가 참여중인 미팅id 확인
        Long meetingId = currentMeetingParticipantRepository.getCurrentMeetingIdByUserId(userId);
        // 큐에 없는 참가자인지 확인
        if (!meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            throw new WebSocketException(ErrorType.MEETING_QUEUE_USER_NOT_FOUND);
        }
        // 큐에서 삭제
        meetingQueueRepository.deleteMeetingQueue(meetingId, userId);
        // 현재 큐 상태 조회하여 응답 생성
        List<MeetingQueueDto.QueueUserDto> queueUserDto = meetingQueueRepository.getMeetingQueueUsers(meetingId);
        MeetingQueueDto.Response payload = MeetingQueueDto.Response.of(queueUserDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void syncQueue(MeetingDto.Request request, Long userId) {
        // 레디스에서 현재 사용자가 참여중인 미팅id 확인
        Long meetingId = currentMeetingParticipantRepository.getCurrentMeetingIdByUserId(userId);
        // 현재 큐 상태 조회하여 응답 생성
        List<MeetingQueueDto.QueueUserDto> queueUserDto = meetingQueueRepository.getMeetingQueueUsers(meetingId);
        MeetingQueueDto.Response payload = MeetingQueueDto.Response.of(queueUserDto);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));
    }
}
