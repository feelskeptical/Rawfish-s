package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.user.type.UserType;
import com.ssafy.rawfishs.common.response.converter.JsonConverter;
import com.ssafy.rawfishs.infrastructure.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Slf4j
@RequiredArgsConstructor
@Repository
public class MeetingParticipantStateRepository {
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    /**
     * 사용자가 현재 참가한 미팅 (List)
     * key = user:{userId}:current-meeting
     *
     *
     * 회의의 특정 참가자 정보 (Hash)
     * key = meeting:{meetingId}:user:{userId}
     * field = userId
     * field = nickname
     * field = userType
     * field = participantType
     *
     *
     * 회의 참가자 목록 (List)
     * key = meeting:{meetingId}:participants
     *
     *
     * 회의의 누적 참가자 수
     * key = meeting:{meetingId}:participant-count
     *
     */

    public static String getMeetingUserKey(Long meetingId, Long userId) {
        return String.format(MEETING_USER_KEY, meetingId, userId);
    }

    public static String getUserCurrentMeetingKey(Long userId) {
        return String.format(USER_CURRENT_MEETING_KEY, userId);
    }

    public static String getMeetingParticipantsKey(Long meetingId) {
        return String.format(MEETING_PARTICIPANTS_KEY, meetingId);
    }

    public static String getMeetingParticipantCountKey(Long meetingId) {
        return String.format(MEETING_PARTICIPANT_COUNT_KEY, meetingId);
    }

    // 특정 유저에 대응하는 특정 미팅이 있는지
    public boolean existsUserCurrentMeeting(Long userId, Long meetingId) {
        return Objects.equals(findUserCurrentMeetingId(userId), meetingId);
    }

    public boolean existsUserCurrentMeeting(Long userId) {
        String userCurrentMeetingKey = getUserCurrentMeetingKey(userId);
        return redisOperator.containsKey(userCurrentMeetingKey);
    }

    public boolean existsMeetingUser(Long userId, Long meetingId) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);
        return redisOperator.containsKey(meetingUserKey);
    }

    public Long findUserCurrentMeetingId(Long userId) {
        String userCurrentMeetingKey = getUserCurrentMeetingKey(userId);
        String value = redisOperator.get(userCurrentMeetingKey);
        return Long.parseLong(value);
    }

    public String getMeetingParticipantInfo(Long meetingId, Long userId, String field) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);
        return (String) redisOperator.hGet(meetingUserKey, field);
    }

    // 특정 미팅의 특정 참여자 정보 조회
    public Optional<MeetingParticipantState> findByMeetingIdAndUserId(Long meetingId, Long userId) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);

        return Optional.ofNullable(redisOperator.hEntries(meetingUserKey))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.deserialize(map, MeetingParticipantState.class));
    }

    // 특정 미팅의 모든 참여자 조회
    public List<MeetingParticipantState> findAll(Long meetingId) {
        String meetingParticipantsKey = getMeetingParticipantsKey(meetingId);
        List<String> range = redisOperator.lRange(meetingParticipantsKey, 0, -1);

        return range.stream()
                .map((userId) ->
                        findByMeetingIdAndUserId(meetingId, Long.valueOf(userId))
                )
                .flatMap(Optional::stream)
                .toList();
    }

    public int getMeetingParticipantCount(Long meetingId) {
        String meetingParticipantCountKey = getMeetingParticipantCountKey(meetingId);
        Object countValue = redisOperator.get(meetingParticipantCountKey);
        if (countValue == null) {
            return 0;
        }
        return Integer.parseInt(countValue.toString());
    }

    // 회의의 참가자 목록
    public void saveMeetingParticipants(Long meetingId, Long userId) {
        String meetingParticipantsKey = getMeetingParticipantsKey(meetingId);
        redisOperator.lRightPush(meetingParticipantsKey, String.valueOf(userId));
    }

    // 회의 누적 참가자 수
    public void saveMeetingParticipantCount(Long meetingId, Long userId) {
        String meetingParticipantCountKey = getMeetingParticipantCountKey(meetingId);

        if (!redisOperator.containsKey(meetingParticipantCountKey)) {
            redisOperator.set(meetingParticipantCountKey, "0");
        }

        redisOperator.incrementBy(meetingParticipantCountKey, 1);
    }

    // 사용자의 현재 참가중인 회의
    public void saveUserCurrentMeeting(Long userId, Long meetingId) {
        String userCurrentMeetingKey = getUserCurrentMeetingKey(userId);
        redisOperator.set(userCurrentMeetingKey, String.valueOf(meetingId));
    }

    // 참가자 정보 저장
    public void saveMeetingUser(Long meetingId, Long userId, MeetingParticipantState meetingParticipant) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);
        redisOperator.hPutAll(meetingUserKey, meetingParticipant.toMap());
    }

    public void deleteUserCurrentMeeting(Long userId) {
        String userCurrentMeetingKey = getUserCurrentMeetingKey(userId);
        redisOperator.delete(userCurrentMeetingKey);
    }

    public void deleteMeetingUser(Long meetingId, Long userId) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);
        redisOperator.hDeleteAll(meetingUserKey);
    }

    public void deleteMeetingParticipants(Long meetingId, Long userId) {
        String meetingParticipantsKey = getMeetingParticipantsKey(meetingId);
        redisOperator.lRemove(meetingParticipantsKey, String.valueOf(userId));
    }

    public void deleteMeetingParticipantsInBatch(Long meetingId) {
        String meetingParticipantsKey = getMeetingParticipantsKey(meetingId);
        String meetingParticipantCountKey = getMeetingParticipantCountKey(meetingId);
        redisOperator.delete(meetingParticipantsKey);
        redisOperator.delete(meetingParticipantCountKey);
    }
}


