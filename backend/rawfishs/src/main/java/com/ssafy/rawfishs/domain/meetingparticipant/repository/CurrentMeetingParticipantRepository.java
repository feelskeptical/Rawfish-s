package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import java.util.Objects;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_USER_REDIS_KEY;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.USER_CURRENT_MEETING_KEY;

@Slf4j
@RequiredArgsConstructor
@Repository
public class CurrentMeetingParticipantRepository {
    private final RedisOperator redisOperator;

    public static String getMeetingUserKey(Long meetingId, Long userId) {
        return String.format(MEETING_USER_REDIS_KEY, meetingId, userId);
    }

    public static String getUserCurrentMeetingKey(Long userId) {
        return String.format(USER_CURRENT_MEETING_KEY, userId);
    }

    public Long getUserCurrentMeetingId(Long userId) {
        String userCurrentMeetingKey = getUserCurrentMeetingKey(userId);
        return Long.valueOf((redisOperator.get(userCurrentMeetingKey)).toString());
    }

    // 특정 유저에 대응하는 특정 미팅이 있는지
    public boolean existsUserCurrentMeeting(Long userId, Long meetingId) {
        return Objects.equals(getUserCurrentMeetingId(userId), meetingId);
    }

    public String getMeetingParticipantInfo(Long meetingId, Long userId, String field) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);
        return (String) redisOperator.hGet(meetingUserKey, field);
    }
}


