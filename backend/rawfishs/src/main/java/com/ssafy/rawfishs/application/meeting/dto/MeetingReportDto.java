package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.application.agenda.dto.AgendaDto;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;

import java.time.Duration;
import java.util.List;

public class MeetingReportDto {
    public record Response(
            String meetingTitle,
            String meetingDescription,
            String summary,
            String keyDecisions,
            Long meetingDurationMinutes,
            int participantCount,
            List<AgendaDto.Response> actionItems,
            List<SttMessagesDto.SttMessageDto> scripts
    ) {
        public static Response of(Meeting meeting, List<AgendaDto.Response> agendaDtos, List<SttMessagesDto.SttMessageDto> scripts) {
            return new MeetingReportDto.Response(
                    meeting.getTitle(),
                    meeting.getDescription(),
                    meeting.getSummary(),
                    meeting.getKeyDecisions(),
                    Duration.between(meeting.getCreatedAt(), meeting.getEndedAt()).toMinutes(),
                    meeting.getParticipantCount(),
                    agendaDtos,
                    scripts
            );
        }
    }
}
