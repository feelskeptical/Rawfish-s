package com.ssafy.rawfishs.application.meeting.dto;

import java.util.List;

public class MeetingParticipantsDto {
    public record Response(
            List<MeetingInfoDto.ParticipantInfo> participants
    ) {
        public static Response of(List<MeetingInfoDto.ParticipantInfo> participants) {
            return new Response(participants);
        }
    }
}
