package com.ssafy.rawfishs.domain.meetingparticipant.model;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.type.UserType;

import java.util.Map;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.HOST;
import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.PARTICIPANT;
import static com.ssafy.rawfishs.domain.user.type.UserType.GUEST;
import static com.ssafy.rawfishs.domain.user.type.UserType.USER;


public record MeetingParticipantState(
        Long userId,
        String nickname,
        UserType userType,
        ParticipantType participantType
) {
    public static MeetingParticipantState createHost(Long userId, String nickname) {
        return new MeetingParticipantState(
                userId,
                nickname,
                USER,
                HOST
        );
    }

    public static MeetingParticipantState createUserParticipant(Long userId, String nickname) {
        return new MeetingParticipantState(
                userId,
                nickname,
                USER,
                PARTICIPANT
        );
    }

    public static MeetingParticipantState createGuestParticipant(Long userId, String nickname) {
        return new MeetingParticipantState(
                userId,
                nickname,
                GUEST,
                PARTICIPANT
        );
    }

    public MeetingParticipant toEntity(User user, Meeting meeting) {
        return MeetingParticipant.builder()
                .nickname(nickname)
                .participantType(participantType)
                .user(user)
                .meeting(meeting)
                .build();
    }

    public Map<String, String> toMap() {
        return Map.of(
                "userId", String.valueOf(userId),
                "nickname", nickname,
                "userType", userType.name(),
                "participantType", participantType.name()
        );
    }
}
