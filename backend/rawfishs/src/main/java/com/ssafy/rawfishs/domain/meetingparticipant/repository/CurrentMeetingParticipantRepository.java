package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_USER_REDIS_KEY;

@Slf4j
@RequiredArgsConstructor
@Repository
public class CurrentMeetingParticipantRepository {
    public static String getMeetingUserKey(Long meetingId, Long userId) {
        return String.format(MEETING_USER_REDIS_KEY, meetingId, userId);
    }
}
