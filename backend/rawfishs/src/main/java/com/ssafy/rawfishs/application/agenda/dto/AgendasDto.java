package com.ssafy.rawfishs.application.agenda.dto;


import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.agenda.model.AgendaState;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;

import java.util.List;

public class AgendasDto {
    public record Response(
            List<AgendasDto.AgendaDto> agendas
    ){
        public static AgendasDto.Response of(List<AgendasDto.AgendaDto> agendas) {
            return new AgendasDto.Response(agendas);
        }
    }

    public record AgendaDto(
            Long id,
            String title,
            boolean isChecked,
            Integer sortOrder,
            int estimatedMinutes
    ){
        public static AgendasDto.AgendaDto from(AgendaState agendaState) {
            return new AgendasDto.AgendaDto(
                    agendaState.id(),
                    agendaState.title(),
                    agendaState.isChecked(),
                    agendaState.sortOrder(),
                    agendaState.estimatedMinutes()
            );
        }

        public static AgendasDto.AgendaDto from(com.ssafy.rawfishs.domain.agenda.entity.Agenda agenda) {
            return new AgendasDto.AgendaDto(
                    agenda.getId(),
                    agenda.getTitle(),
                    agenda.isChecked(),
                    agenda.getSortOrder(),
                    agenda.getEstimatedMinutes()
            );
        }

        public Agenda toEntity(Meeting meeting) {
            return Agenda.builder()
                    .title(title)
                    .isChecked(isChecked)
                    .sortOrder(sortOrder)
                    .estimatedMinutes(estimatedMinutes)
                    .redisAgendaId(id == null ? null : id.intValue())
                    .meeting(meeting)
                    .build();
        }
    }
}
