package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.type.UserType;

import java.time.LocalDateTime;
import java.util.List;

public class MeetingInfoDto {
    public record Response(
            String title,
            String joinCode,
            Schedule schedule,
            List<ParticipantInfo> participants,
            int totalAgendaCount
    ) {
        public static Response from(Meeting meeting, List<ParticipantInfo> participants, List<AgendasDto.AgendaDto> agendas) {
            int totalAgendaCount = agendas.size();

            // 예상 종료 시간 계산 (시작 시간 + 모든 안건의 예상 시간 합산)
            LocalDateTime startDateTime = meeting.getCreatedAt();

            int totalEstimatedMinutes = agendas.stream()
                    .mapToInt(AgendasDto.AgendaDto::estimatedMinutes)
                    .sum();

            LocalDateTime estimatedEndDateTime = startDateTime.plusMinutes(totalEstimatedMinutes);
            LocalDateTime estimatedDuration = estimatedEndDateTime;

            Schedule schedule = Schedule.of(
                    startDateTime,
                    estimatedEndDateTime,
                    estimatedDuration
            );

            return new Response(
                    meeting.getTitle(),
                    meeting.getJoinCode(),
                    schedule,
                    participants,
                    totalAgendaCount
            );
        }
    }

    public record ParticipantInfo(
            Long userId,
            String nickname,
            ParticipantType participantType,
            UserType userType
    ) {
        public MeetingParticipant of(ParticipantType role, String nickname, User user, Meeting meeting) {
            return MeetingParticipant.builder()
                    .role(role)
                    .nickname(nickname)
                    .user(user)
                    .meeting(meeting)
                    .build();
        }
    }

    public record Schedule(
            LocalDateTime startDateTime,
            LocalDateTime estimatedEndDateTime,
            LocalDateTime estimatedDuration
    ) {
        public static Schedule of(LocalDateTime startDateTime, LocalDateTime estimatedEndDateTime, LocalDateTime estimatedDuration) {
            return new Schedule(
                    startDateTime,
                    estimatedEndDateTime,
                    estimatedDuration
            );
        }
    }
}
