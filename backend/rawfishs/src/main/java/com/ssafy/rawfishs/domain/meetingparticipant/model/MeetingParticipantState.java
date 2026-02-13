package com.ssafy.rawfishs.domain.meetingparticipant.model;

import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.type.UserType;


public record MeetingParticipantState(
        Long userId,
        String nickname,
        UserType userType,
        ParticipantType participantType
) {
}
