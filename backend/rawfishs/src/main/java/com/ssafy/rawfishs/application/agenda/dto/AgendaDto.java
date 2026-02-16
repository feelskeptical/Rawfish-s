package com.ssafy.rawfishs.application.agenda.dto;

import com.ssafy.rawfishs.domain.agenda.entity.Agenda;

public class AgendaDto {
    public record Response(
            Long agendaId,
            String title,
            Integer sortOrder,
            int estimatedMinutes,
            String actionItem,
            String agendaSummary
    ) {
        public static Response from(Agenda agenda) {
            return new Response(
                    agenda.getId(),
                    agenda.getTitle(),
                    agenda.getSortOrder(),
                    agenda.getEstimatedMinutes(),
                    agenda.getActionItem(),
                    agenda.getSummary()
            );
        }
    }
}
