package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.application.agenda.dto.AgendaDto;
import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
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

    public record AiResponse(
            String summary,
            String keyDecisions,
            List<AiAgendaSummary> agendaSummaries,
            List<AiActionItem> actionItems
    ) {
    }

    public record AiAgendaSummary(
            Long agendaKey,
            String agendaTitle,
            String summary
    ) {
    }

    public record AiActionItem(
            Long agendaKey,
            String actionItem
    ) {
    }
}
