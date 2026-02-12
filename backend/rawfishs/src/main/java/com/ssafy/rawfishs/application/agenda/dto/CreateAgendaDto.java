package com.ssafy.rawfishs.application.agenda.dto;

import java.util.Map;

public class CreateAgendaDto {
    public record Request(
            String title,
            Integer sortOrder,
            int estimatedMinutes
    ) {
        public Map<String, String> toMap(String agendaId) {
            return Map.of(
                    "id", agendaId,
                    "title", title,
                    "sortOrder", String.valueOf(sortOrder),
                    "estimatedMinutes", String.valueOf(estimatedMinutes),
                    "isChecked", String.valueOf(false)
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
