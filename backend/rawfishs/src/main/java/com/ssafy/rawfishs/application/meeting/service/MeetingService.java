package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.type.Role;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import io.livekit.server.AccessToken;
import io.livekit.server.RoomJoin;
import io.livekit.server.RoomName;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;

@Service
@RequiredArgsConstructor
public class MeetingService {
    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 8;

    private final MeetingRepository meetingRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final UserRepository userRepository;
    private final SecureRandom random = new SecureRandom();

    @Value("${livekit.api.key}")
    private String liveKitApiKey;

    @Value("${livekit.api.secret}")
    private String liveKitApiSecret;

    @Value("${livekit.room-url-prefix:}")
    private String roomUrlPrefix;

    @Transactional
    public MeetingCreateDto.Response createMeeting(MeetingCreateDto.Request request, Long userId, String username) {
        String joinCode = generateUniqueJoinCode();
        String roomName = request.title();
        String roomUrl = buildRoomUrl(roomName);

        Meeting meeting = Meeting.builder()
                .title(request.title())
                .isActive(true)
                .roomUrl(roomUrl)
                .joinCode(joinCode)
                .endedAt(null)
                .build();

        Meeting savedMeeting = meetingRepository.save(meeting);
        User hostUser = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));
        MeetingParticipant hostParticipant = MeetingParticipant.builder()
                .role(Role.HOST)
                .user(hostUser)
                .meeting(savedMeeting)
                .build();
        meetingParticipantRepository.save(hostParticipant);
        String token = createToken(roomName, username);

        return new MeetingCreateDto.Response(
                savedMeeting.getId(),
                joinCode,
                roomName,
                roomUrl,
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

    private String buildRoomUrl(String roomName) {
        if (roomUrlPrefix == null || roomUrlPrefix.isBlank()) {
            return roomName;
        }
        String normalizedPrefix = roomUrlPrefix.endsWith("/")
                ? roomUrlPrefix.substring(0, roomUrlPrefix.length() - 1)
                : roomUrlPrefix;
        return normalizedPrefix + "/" + roomName;
    }
}
