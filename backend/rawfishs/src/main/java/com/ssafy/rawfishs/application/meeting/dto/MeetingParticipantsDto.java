package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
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
