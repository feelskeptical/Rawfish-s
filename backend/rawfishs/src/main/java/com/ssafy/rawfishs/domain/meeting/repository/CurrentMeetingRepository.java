package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_JOIN_CODE_REDIS_KEY;

@RequiredArgsConstructor
@Repository
public class CurrentMeetingRepository {
    private final RedisOperator redisOperator;

    public String getMeetingJoinCodeKey(String joinCode) {
        return String.format(MEETING_JOIN_CODE_REDIS_KEY, joinCode);
    }

    public void deleteMeetingJoinCode(String joinCode) {
        String metingJoinCodeKey = getMeetingJoinCodeKey(joinCode);
        redisOperator.delete(metingJoinCodeKey);
    }
}
