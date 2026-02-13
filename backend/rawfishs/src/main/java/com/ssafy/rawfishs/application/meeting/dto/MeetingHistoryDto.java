package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

public class MeetingHistoryDto {
    public record Item(
            Long meetingId,
            String title,
            long durationMinutes,
            LocalDate date,
            ParticipantType participantType,
            int participantCount
    ) {
        public static Item from(MeetingParticipant participant) {
            Meeting meeting = participant.getMeeting();
            LocalDateTime startedAt = meeting.getCreatedAt();
            LocalDateTime endedAt = meeting.getEndedAt();
            long durationMinutes = endedAt == null ? 0 : Duration.between(startedAt, endedAt).toMinutes();
            LocalDate date = startedAt == null ? null : startedAt.toLocalDate();

            return new Item(
                    meeting.getId(),
                    meeting.getTitle(),
                    durationMinutes,
                    date,
                    participant.getParticipantType(),
                    meeting.getParticipantCount()
            );
        }
    }
}
