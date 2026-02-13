package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.domain.meeting.model.MeetingQueueState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Set;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@RequiredArgsConstructor
@Repository
public class MeetingQueueRepository {
    private final RedisOperator redisOperator;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    /**
     * 발언 대기열 (sortedSet)
     * key = meeting:{meetingId}:queue
     * score = System.currentTimeMillis()
     * value = userId
     */

    //  Key 생성
    public static String getMeetingQueueKey(Long meetingId) {
        return String.format(MEETING_QUEUE_KEY, meetingId);
    }

    //  Value 생성
    public static String getMeetingQueueValue(Long userId) {
        return String.valueOf(userId);
    }

    public void save(Long meetingId, Long userId) {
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

    public List<MeetingQueueState> findAll(Long meetingId) {
        String meetingQueueKey = getMeetingQueueKey(meetingId);

        Set<ZSetOperations.TypedTuple<String>> tuples = redisOperator.zRangeWithScores(meetingQueueKey, 0, -1);

        if (tuples == null || tuples.isEmpty()) {
            return List.of();
        }

        return tuples.stream()
                .map(tuple ->
                        new MeetingQueueState(
                                Long.parseLong(tuple.getValue()),
                                tuple.getScore().longValue()
                        )
                )
                .toList();
    }
}
