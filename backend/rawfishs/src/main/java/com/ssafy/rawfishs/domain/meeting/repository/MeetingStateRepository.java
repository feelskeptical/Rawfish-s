package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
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

    public void deleteMeetingJoinCode(String joinCode) {
        String metingJoinCodeKey = getMeetingJoinCodeKey(joinCode);
        redisOperator.delete(metingJoinCodeKey);
    }

    public void addMeeting(Long meetingId) {
        redisOperator.setAdd(MEETING_ACTIVE_KEY, meetingId.toString());
    }

    public void deleteMeeting(Long meetingId) {
        redisOperator.setRemove(MEETING_ACTIVE_KEY, meetingId.toString());
    }
}
