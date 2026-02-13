package com.ssafy.rawfishs.application.meeting.dto;

import java.util.List;

public class MeetingLeaveDto {
    public record Response(
            List<MeetingParticipantsDto.ParticipantInfo> participants,
            List<MeetingQueueDto.QueueUserDto> queueUsers
    ) {
        public static MeetingLeaveDto.Response of(List<MeetingParticipantsDto.ParticipantInfo> participants, List<MeetingQueueDto.QueueUserDto> queueUsers) {
            return new MeetingLeaveDto.Response(participants, queueUsers);
        }
    }
}
