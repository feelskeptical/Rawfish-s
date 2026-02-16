package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;

import java.time.Duration;
import java.time.LocalDate;

public class MeetingHistoryDto {
    public record Response(
            Long meetingId,
            String title,
            long durationMinutes,
            LocalDate date,
            ParticipantType participantType,
            int participantCount
    ) {
        public static Response from(MeetingParticipant participant) {
            Meeting meeting = participant.getMeeting();

            return new Response(
                    meeting.getId(),
                    meeting.getTitle(),
                    Duration.between(meeting.getCreatedAt(), meeting.getEndedAt()).toMinutes(),
                    meeting.getCreatedAt().toLocalDate(),
                    participant.getParticipantType(),
                    meeting.getParticipantCount()
            );
        }
    }
}
