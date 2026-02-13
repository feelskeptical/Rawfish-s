package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingQueueDto;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.model.MeetingQueueState;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.IntStream;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingQueueService {
    private final MeetingQueueRepository meetingQueueRepository;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;
    private final SimpMessageSendingOperations messageTemplate;

    public void addQueue(MeetingDto.Request request, Long meetingId, Long userId) {
        // 이미 큐에 있는 참가자인지 확인
        if (meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            throw new WebSocketException(ErrorType.ALREADY_JOINED_QUEUE);
        }

        // 큐에 저장
        meetingQueueRepository.save(meetingId, userId);

        // 현재 큐 상태 조회
        List<MeetingQueueState> meetingQueueStates = meetingQueueRepository.findAll(meetingId);

        // 응답 생성
        List<MeetingQueueDto.QueueUserDto> queueUserDtos = toQueueUserDto(meetingId, meetingQueueStates);
        MeetingQueueDto.Response payload = MeetingQueueDto.Response.of(queueUserDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        // redis pub sub에 발행
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void removeQueue(MeetingDto.Request request, Long meetingId, Long userId) {
        // 큐에 없는 참가자인지 확인
        if (!meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            throw new WebSocketException(ErrorType.MEETING_QUEUE_USER_NOT_FOUND);
        }

        // 큐에서 삭제
        meetingQueueRepository.deleteMeetingQueue(meetingId, userId);

        // 현재 큐 상태 조회
        List<MeetingQueueState> meetingQueueStates = meetingQueueRepository.findAll(meetingId);

        // 응답 생성
        List<MeetingQueueDto.QueueUserDto> queueUserDtos = toQueueUserDto(meetingId, meetingQueueStates);
        MeetingQueueDto.Response payload = MeetingQueueDto.Response.of(queueUserDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        // redis pub sub에 발행
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public void syncQueue(MeetingDto.Request request, Long meetingId, String name) {
        // 현재 큐 상태 조회
        List<MeetingQueueState> meetingQueueStates = meetingQueueRepository.findAll(meetingId);

        // 응답 생성
        List<MeetingQueueDto.QueueUserDto> queueUserDtos = toQueueUserDto(meetingId, meetingQueueStates);
        MeetingQueueDto.Response payload = MeetingQueueDto.Response.of(queueUserDtos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        // private channel에 발송
        messageTemplate.convertAndSendToUser(name, "/queue" + MEETING_PRIVATE_CHANNEL, response);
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
}
