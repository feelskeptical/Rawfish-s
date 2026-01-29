package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.type.UserType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import io.livekit.server.AccessToken;
import io.livekit.server.RoomJoin;
import io.livekit.server.RoomName;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Service
@RequiredArgsConstructor
public class MeetingService {
    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 8;
    private static final Duration MEETING_CACHE_TTL = Duration.ofDays(1);

    private final MeetingRepository meetingRepository;
    private final UserRepository userRepository;
    private final RedisOperator redisOperator;
    private final SecureRandom random = new SecureRandom();

    @Value("${livekit.api.key}")
    private String liveKitApiKey;

    @Value("${livekit.api.secret}")
    private String liveKitApiSecret;

    @Transactional
    public MeetingCreateDto.Response createMeeting(MeetingCreateDto.Request request, Long userId, String username) {
        String joinCode = generateUniqueJoinCode();
        String roomName = request.title();

        Meeting meeting = Meeting.builder()
                .title(request.title())
                .description(request.description())
                .isActive(true)
                .joinCode(joinCode)
                .endedAt(null)
                .build();

        Meeting savedMeeting = meetingRepository.save(meeting);
        String joinCodeKey = String.format(MEETING_JOIN_CODE_REDIS_KEY, joinCode);
        redisOperator.set(joinCodeKey, String.valueOf(savedMeeting.getId()));
        User hostUser = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));
        MeetingParticipant hostParticipant = MeetingParticipant.builder()
                .role(ParticipantType.HOST)
                .user(hostUser)
                .meeting(savedMeeting)
                .nickname(request.nickname())
                .build();
        saveHostParticipantCache(savedMeeting.getId(), hostUser, request.nickname());
        String token = createToken(roomName, request.nickname());

        return new MeetingCreateDto.Response(
                savedMeeting.getId(),
                hostUser.getId(),
                joinCode,
                token,
                request.title(),
                request.description(),
                request.nickname()
        );
    }

    @Transactional(readOnly = true)
    public MeetingJoinDto.Response getMeetingJoinInfo(String joinCode) {
        Meeting meeting = getActiveMeetingByJoinCode(joinCode);
        Long meetingId = meeting.getId();

        String hostNickname = findHostNicknameFromCache(meetingId);

        return new MeetingJoinDto.Response(
                hostNickname,
                meeting.getDescription(),
                meeting.getTitle()
        );
    }

    @Transactional
    public MeetingJoinDto.JoinResponse joinMeeting(String joinCode, MeetingJoinDto.Request request, Long userId, boolean isGuest) {
        Meeting meeting = getActiveMeetingByJoinCode(joinCode);
        Long meetingId = meeting.getId();

        Long joinUserId = userId;
        if (isGuest) {
            joinUserId = generateGuestUserId();
            saveGuestParticipantCache(meetingId, joinUserId, request.nickname());
        } else {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));
            saveParticipantCacheForJoin(meetingId, user, request.nickname(), false);
        }

        String token = createToken(meeting.getTitle(), request.nickname());

        return new MeetingJoinDto.JoinResponse(
                meetingId,
                joinUserId,
                token
        );
    }

    private String createToken(String roomName, String participantName) {
        AccessToken token = new AccessToken(liveKitApiKey, liveKitApiSecret);
        token.setName(participantName);
        token.setIdentity(participantName);
        token.addGrants(new RoomJoin(true), new RoomName(roomName));
        return token.toJwt();
    }

    private Meeting getActiveMeetingByJoinCode(String joinCode) {
        String joinCodeKey = String.format(MEETING_JOIN_CODE_REDIS_KEY, joinCode);
        Object meetingIdValue = redisOperator.get(joinCodeKey);
        if (meetingIdValue == null) {
            throw new BusinessException(ErrorType.MEETING_NOT_FOUND);
        }
        Long meetingId = Long.valueOf(meetingIdValue.toString());

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        if (!meeting.isActive() || meeting.getEndedAt() != null) {
            throw new BusinessException(ErrorType.MEETING_ACCESS_DENIED);
        }
        return meeting;
    }

    private String generateUniqueJoinCode() {
        String joinCode = generateJoinCode();
        while (meetingRepository.existsByJoinCode(joinCode)) {
            joinCode = generateJoinCode();
        }
        return joinCode;
    }

    private String generateJoinCode() {
        StringBuilder builder = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            int index = random.nextInt(CODE_CHARS.length());
            builder.append(CODE_CHARS.charAt(index));
        }
        return builder.toString();
    }

    private void saveHostParticipantCache(Long meetingId, User user, String nickname) {
        saveParticipantCache(meetingId, user, nickname, UserType.USER, ParticipantType.HOST);
    }

    private String findHostNicknameFromCache(Long meetingId) {
        String participantsKey = String.format(MEETING_PARTICIPANTS_REDIS_KEY, meetingId);
        List<Object> participantIds = redisOperator.lRange(participantsKey, 0, -1);
        if (participantIds == null || participantIds.isEmpty()) {
            return null;
        }

        for (Object participantId : participantIds) {
            Long userId = Long.valueOf(participantId.toString());
            String userKey = String.format(MEETING_USER_REDIS_KEY, meetingId, userId);
            Object participantType = redisOperator.hGet(userKey, "participantType");
            if (participantType != null && ParticipantType.HOST.name().equals(participantType.toString())) {
                Object nickname = redisOperator.hGet(userKey, "nickname");
                return nickname == null ? null : nickname.toString();
            }
        }
        return null;
    }

    public void saveParticipantCacheForJoin(Long meetingId, User user, String nickname, boolean isGuest) {
        UserType userType = isGuest ? UserType.GUEST : UserType.USER;
        saveParticipantCache(meetingId, user, nickname, userType, ParticipantType.PARTICIPANT);
    }

    private void saveParticipantCache(Long meetingId, User user, String nickname, UserType userType, ParticipantType participantType) {
        String participantsKey = String.format(MEETING_PARTICIPANTS_REDIS_KEY, meetingId);
        String userKey = String.format(MEETING_USER_REDIS_KEY, meetingId, user.getId());
        String userMeetingKey = String.format(USER_CURRENT_MEETING_KEY, user.getId());

        if (!redisOperator.containsKey(userKey)) {
            redisOperator.lRightPush(participantsKey, String.valueOf(user.getId()));
        }
        redisOperator.hPutAll(userKey, Map.of(
                "userId", String.valueOf(user.getId()),
                "nickname", nickname,
                "userType", userType.name(),
                "participantType", participantType.name()
        ));
        redisOperator.set(userMeetingKey, String.valueOf(meetingId), MEETING_CACHE_TTL);
    }

    private void saveGuestParticipantCache(Long meetingId, Long guestUserId, String nickname) {
        String participantsKey = String.format(MEETING_PARTICIPANTS_REDIS_KEY, meetingId);
        String userKey = String.format(MEETING_USER_REDIS_KEY, meetingId, guestUserId);
        String userMeetingKey = String.format(USER_CURRENT_MEETING_KEY, guestUserId);

        if (!redisOperator.containsKey(userKey)) {
            redisOperator.lRightPush(participantsKey, String.valueOf(guestUserId));
        }
        redisOperator.hPutAll(userKey, Map.of(
                "userId", String.valueOf(guestUserId),
                "nickname", nickname,
                "userType", UserType.GUEST.name(),
                "participantType", ParticipantType.PARTICIPANT.name()
        ));
        redisOperator.set(userMeetingKey, String.valueOf(meetingId), MEETING_CACHE_TTL);
    }

    private Long generateGuestUserId() {
        long userId;
        do {
            userId = -Math.abs(random.nextLong());
            if (userId == 0) {
                userId = -1;
            }
        } while (redisOperator.containsKey(String.format(USER_CURRENT_MEETING_KEY, userId)));
        return userId;
    }
}
