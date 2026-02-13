package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;

import java.time.LocalDateTime;
import java.util.List;

public class MeetingInfoDto {
    public record Response(
            String title,
            String joinCode,
            AgendaSchedule schedule,
            List<MeetingParticipantsDto.ParticipantInfo> participants,
            int totalAgendaCount
    ) {
        public static Response from(Meeting meeting, List<MeetingParticipantsDto.ParticipantInfo> participants, List<AgendasDto.AgendaDto> agendas, AgendaSchedule schedule) {
            return new Response(
                    meeting.getTitle(),
                    meeting.getJoinCode(),
                    schedule,
                    participants,
                    agendas.size()
            );
        }
    }

    public record AgendaSchedule(
            LocalDateTime startDateTime,
            LocalDateTime estimatedEndDateTime,
            LocalDateTime estimatedDuration
    ) {
        public static AgendaSchedule of(LocalDateTime startDateTime, LocalDateTime estimatedEndDateTime, LocalDateTime estimatedDuration) {
            return new AgendaSchedule(
                    startDateTime,
                    estimatedEndDateTime,
                    estimatedDuration
            );
        }
    }
}
