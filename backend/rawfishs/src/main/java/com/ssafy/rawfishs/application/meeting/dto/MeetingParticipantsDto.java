package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.type.UserType;

import java.util.List;

public class MeetingParticipantsDto {
    public record Response(
            List<MeetingParticipantsDto.ParticipantInfo> participants
    ) {
        public static Response of(List<MeetingParticipantsDto.ParticipantInfo> participants) {
            return new Response(participants);
        }
    }

    public record ParticipantInfo(
            Long userId,
            String nickname,
            ParticipantType participantType,
            UserType userType
    ) {
        public MeetingParticipant from(ParticipantType role, User user, Meeting meeting) { // 이거 필요한가
            return MeetingParticipant.builder()
                    .role(role)
                    .nickname(nickname)
                    .user(user)
                    .meeting(meeting)
                    .build();
        }

        public static ParticipantInfo from(MeetingParticipantState meetingParticipantState) {
            return new ParticipantInfo(
                    meetingParticipantState.userId(),
                    meetingParticipantState.nickname(),
                    meetingParticipantState.participantType(),
                    meetingParticipantState.userType()
            );
        }
    }
}
