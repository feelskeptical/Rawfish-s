package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_USER_REDIS_KEY;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.USER_MEETING_REDIS_KEY;

@Slf4j
@RequiredArgsConstructor
@Repository
public class CurrentMeetingParticipantRepository {
    private final RedisOperator redisOperator;

    private static String getUserCurrentMeetingKey(Long userId) {
        return String.format(USER_MEETING_REDIS_KEY, userId);
    }

    public static String getMeetingUserKey(Long meetingId, Long userId) {
        return String.format(MEETING_USER_REDIS_KEY, meetingId, userId);
    }

    public Long getCurrentMeetingIdByUserId(Long userId) {
        String userCurrentMeetingKey= getUserCurrentMeetingKey(userId);
        Object value = redisOperator.get(userCurrentMeetingKey);
        return Long.parseLong(value.toString());
    }
}
