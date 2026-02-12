package com.ssafy.rawfishs.application.agenda.dto;

import java.util.Map;

public class CreateAgendasDto {
    public record Request(
            String title,
            Integer sortOrder,
            int estimatedMinutes
    ) {
        public Map<String, String> toMap(Long agendaId) {
            return Map.of(
                    "id", String.valueOf(agendaId),
                    "title", title,
                    "sortOrder", String.valueOf(sortOrder),
                    "estimatedMinutes", String.valueOf(estimatedMinutes),
                    "isChecked", String.valueOf(false)
            );
        }
    }
}
