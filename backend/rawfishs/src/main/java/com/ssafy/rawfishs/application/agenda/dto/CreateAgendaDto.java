package com.ssafy.rawfishs.application.agenda.dto;

import com.ssafy.rawfishs.domain.agenda.model.AgendaState;

public class CreateAgendaDto {
    public record Request(
            String title,
            Integer sortOrder,
            int estimatedMinutes
    ) {
        public AgendaState toAgendaState(Long agendaId) {
            return new AgendaState(
                    agendaId,
                    title,
                    sortOrder,
                    false,
                    estimatedMinutes
            );
        }
    }

    public record Response(
        Long agendaId
    ) {
        public static Response of(Long agendaId) {
            return new Response(agendaId);
        }
    }
}
