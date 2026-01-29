package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.application.meeting.dto.MeetingQueueDto;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@RequiredArgsConstructor
@Repository
public class MeetingQueueRepository {
    private final RedisOperator redisOperator;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;
    /*
    * 발언 대기열
    *  sortedSet
    *
    *
    * */

    //  Key 생성
    public static String getMeetingQueueKey(Long meetingId) {
        return String.format(MEETING_QUEUE_REDIS_KEY, meetingId);
    }

    //  Value 생성
    public static String getMeetingQueueValue(Long userId) {
        return String.valueOf(userId);
    }

    public void saveMeetingQueue(Long meetingId, Long userId) {
        String meetingQueueKey = getMeetingQueueKey(meetingId);
        String meetingQueueValue = getMeetingQueueValue(userId);
        redisOperator.zAdd(meetingQueueKey, meetingQueueValue, (double) System.currentTimeMillis());
    }

    public boolean existsByMeetingIdAndUserId(Long meetingId, Long userId) {
        String meetingQueueKey = getMeetingQueueKey(meetingId);
        String meetingQueueValue = getMeetingQueueValue(userId);
        return redisOperator.zContains(meetingQueueKey, meetingQueueValue);
    }

    public void deleteMeetingQueue(Long meetingId, Long userId) {
        String meetingQueueKey = getMeetingQueueKey(meetingId);
        String meetingQueueValue = getMeetingQueueValue(userId);
        redisOperator.zRemove(meetingQueueKey, meetingQueueValue);
    }

    public void deleteMeetingQueueInBatch(Long meetingId) {
        String meetingQueueKey = getMeetingQueueKey(meetingId);
        redisOperator.delete(meetingQueueKey);
    }

    public List<MeetingQueueDto.QueueUserDto> getMeetingQueueUsers(Long meetingId) {
        String meetingQueueKey = getMeetingQueueKey(meetingId);
        AtomicInteger order = new AtomicInteger(1);

        return redisOperator.zRangeWithScores(meetingQueueKey)
                .stream()
                .map(tuple -> {
                    Long queueUserId = Long.parseLong(tuple.getValue().toString());

                    String name = currentMeetingParticipantRepository.getMeetingParticipantInfo(meetingId, queueUserId, "name");

                    LocalTime enqueuedAt = Instant.ofEpochMilli(tuple.getScore().longValue())
                            .atZone(ZoneId.systemDefault())
                            .toLocalTime();

                    return MeetingQueueDto.QueueUserDto.of(name, order.getAndIncrement(), enqueuedAt
                    );
                })
                .toList();
    }
}
