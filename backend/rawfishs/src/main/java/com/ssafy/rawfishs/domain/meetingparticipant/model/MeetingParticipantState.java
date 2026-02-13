package com.ssafy.rawfishs.domain.meetingparticipant.model;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.type.UserType;


public record MeetingParticipantState(
        Long userId,
        String nickname,
        UserType userType,
        ParticipantType participantType
) {
    public MeetingParticipant toEntity(User user, Meeting meeting) {
        return MeetingParticipant.builder()
                .nickname(nickname)
                .participantType(participantType)
                .user(user)
                .meeting(meeting)
                .build();
    }
}
