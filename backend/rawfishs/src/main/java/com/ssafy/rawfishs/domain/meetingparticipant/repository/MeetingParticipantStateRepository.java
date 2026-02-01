package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import com.ssafy.rawfishs.application.meeting.dto.MeetingInfoDto;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.type.UserType;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.List;
import java.util.Objects;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Slf4j
@RequiredArgsConstructor
@Repository
public class MeetingParticipantStateRepository {
    private final RedisOperator redisOperator;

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

    public static String getMeetingMemberIdsKey(Long meetingId) {
        return String.format(MEETING_MEMBER_IDS_KEY, meetingId);
    }

    public static String getMeetingGuestNicknamesKey(Long meetingId) {
        return String.format(MEETING_GUEST_NICKNAMES_KEY, meetingId);
    }

    public Long getUserCurrentMeetingId(Long userId) {
        String userCurrentMeetingKey = getUserCurrentMeetingKey(userId);
        return Long.valueOf((redisOperator.get(userCurrentMeetingKey)).toString());
    }

    // 특정 유저에 대응하는 특정 미팅이 있는지
    public boolean existsUserCurrentMeeting(Long userId, Long meetingId) {
        return Objects.equals(getUserCurrentMeetingId(userId), meetingId);
    }

    public boolean existsUserCurrentMeetingKey(Long userId) {
        String userCurrentMeetingKey = getUserCurrentMeetingKey(userId);
        return redisOperator.containsKey(userCurrentMeetingKey);
    }

    public String getMeetingParticipantInfo(Long meetingId, Long userId, String field) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);
        return (String) redisOperator.hGet(meetingUserKey, field);
    }

    // 특정 미팅의 특정 참여자 조회
    public MeetingInfoDto.ParticipantInfo getMeetingParticipant(Long meetingId, Long userId) {
        String meetingUserKey = getMeetingUserKey(meetingId, userId);

        String nickname = redisOperator.hGet(meetingUserKey, "nickname").toString();
        ParticipantType participantType = ParticipantType.from(redisOperator.hGet(meetingUserKey, "participantType").toString());
        UserType userType = UserType.from(redisOperator.hGet(meetingUserKey, "userType").toString());

        return new MeetingInfoDto.ParticipantInfo(Long.valueOf(userId.toString()), nickname, participantType, userType);
    }

    // 특정 미팅의 모든 참여자 조회
    public List<MeetingInfoDto.ParticipantInfo> getMeetingParticipants(Long meetingId) {
        String meetingParticipantsKey = getMeetingParticipantsKey(meetingId);
        List<Object> range = redisOperator.lRange(meetingParticipantsKey, 0, -1);

        return range.stream()
                .map((userId)->
                getMeetingParticipant(meetingId, Long.valueOf(userId.toString())))
                .toList();
    }

    public int getMeetingParticipantCount(Long meetingId) {
        String meetingParticipantCountKey = getMeetingParticipantCountKey(meetingId);
        Object countValue = redisOperator.get(meetingParticipantCountKey);
        if (countValue == null) {
            String memberIdsKey = getMeetingMemberIdsKey(meetingId);
            String guestNicknamesKey = getMeetingGuestNicknamesKey(meetingId);
            long memberCount = Math.max(0L, safeLong(redisOperator.sCard(memberIdsKey)));
            long guestCount = Math.max(0L, safeLong(redisOperator.sCard(guestNicknamesKey)));
            return Math.toIntExact(memberCount + guestCount);
        }
        return Integer.parseInt(countValue.toString());
    }

    public void saveMeetingParticipant(Long meetingId,
                                       Long userId,
                                       String nickname,
                                       String userType,
                                       String participantType,
                                       Duration ttl) {
        String meetingParticipantsKey = getMeetingParticipantsKey(meetingId);
        String meetingParticipantCountKey = getMeetingParticipantCountKey(meetingId);
        String meetingMemberIdsKey = getMeetingMemberIdsKey(meetingId);
        String meetingGuestNicknamesKey = getMeetingGuestNicknamesKey(meetingId);
        String meetingUserKey = getMeetingUserKey(meetingId, userId);
        String userMeetingKey = getUserCurrentMeetingKey(userId);

        if (!redisOperator.containsKey(meetingUserKey)) {
            List<Object> participantIds = redisOperator.lRange(meetingParticipantsKey, 0, -1);
            boolean alreadyInList = participantIds != null && participantIds.stream()
                    .anyMatch((id) -> String.valueOf(userId).equals(id.toString()));
            if (!alreadyInList) {
                redisOperator.lRightPush(meetingParticipantsKey, String.valueOf(userId));
            }
        }

        boolean isUniqueParticipant = false;
        if (UserType.USER.name().equals(userType)) {
            isUniqueParticipant = redisOperator.sAdd(meetingMemberIdsKey, String.valueOf(userId));
        } else {
            isUniqueParticipant = redisOperator.sAdd(meetingGuestNicknamesKey, nickname);
        }

        if (isUniqueParticipant) {
            if (!redisOperator.containsKey(meetingParticipantCountKey)) {
                redisOperator.set(meetingParticipantCountKey, 0, ttl);
            }
            redisOperator.incrementBy(meetingParticipantCountKey, 1);
        }

        redisOperator.hPutAll(meetingUserKey, java.util.Map.of(
                "userId", String.valueOf(userId),
                "nickname", nickname,
                "userType", userType,
                "participantType", participantType
        ));
        redisOperator.set(userMeetingKey, String.valueOf(meetingId), ttl);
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
        redisOperator.remove(meetingParticipantsKey,userId);
    }

    public void deleteMeetingParticipantsInBatch(Long meetingId) {
        String meetingParticipantsKey = getMeetingParticipantsKey(meetingId);
        String meetingParticipantCountKey = getMeetingParticipantCountKey(meetingId);
        String meetingMemberIdsKey = getMeetingMemberIdsKey(meetingId);
        String meetingGuestNicknamesKey = getMeetingGuestNicknamesKey(meetingId);
        redisOperator.delete(meetingParticipantsKey);
        redisOperator.delete(meetingParticipantCountKey);
        redisOperator.delete(meetingMemberIdsKey);
        redisOperator.delete(meetingGuestNicknamesKey);
    }

    private long safeLong(Long value) {
        return value == null ? 0L : value;
    }
}


