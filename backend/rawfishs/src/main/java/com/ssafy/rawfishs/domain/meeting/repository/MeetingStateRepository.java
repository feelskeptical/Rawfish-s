package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.infrastructure.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_ACTIVE_KEY;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_JOIN_CODE_KEY;

@RequiredArgsConstructor
@Repository
public class MeetingStateRepository {
    private final RedisOperator redisOperator;

    public String getMeetingJoinCodeKey(String joinCode) {
        return String.format(MEETING_JOIN_CODE_KEY, joinCode);
    }

    public Long findByJoinCode(String joinCode) {
        String meetingJoinCodeKey = getMeetingJoinCodeKey(joinCode);
        return Long.parseLong(redisOperator.get(meetingJoinCodeKey));
    }

    public void saveActiveMeeting(Long meetingId) {
        redisOperator.setAdd(MEETING_ACTIVE_KEY, meetingId.toString());
    }

    public boolean tryReserveJoinCode(Long meetingId, String joinCode) {
        String meetingJoinCodeKey = getMeetingJoinCodeKey(joinCode);
        return redisOperator.setnx(meetingJoinCodeKey, meetingId.toString());
    }

    public void deleteActiveMeeting(Long meetingId) {
        redisOperator.setRemove(MEETING_ACTIVE_KEY, meetingId.toString());
    }

    public void deleteMeetingJoinCode(String joinCode) {
        String meetingJoinCodeKey = getMeetingJoinCodeKey(joinCode);
        redisOperator.delete(meetingJoinCodeKey);
    }
}
