package com.ssafy.rawfishs.application.agenda.dto;

import java.util.HashMap;
import java.util.Map;

public class CreateAgendaDto {
    public record Request(
            String title,
            Integer sortOrder,
            int estimatedMinutes
    ) {
        public Map<String, Object> toMap() {
            Map<String, Object> map = new HashMap<>();
            map.put("title", title);
            map.put("sortOrder", sortOrder);
            map.put("estimatedMinutes", estimatedMinutes);
            map.put("isChecked", false);
            return map;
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
