package com.ssafy.rawfishs.application.agenda.dto;

import java.util.HashMap;
import java.util.Map;

public class CreateAgendaDto {
    public record Request(
            String title,
            Integer sortOrder,
            int estimatedMinutes
    ) {
        public Map<String, Object> toMap(String agendaId) {
            Map<String, Object> map = new HashMap<>();
            map.put("id", agendaId);
            map.put("title", title);
            map.put("sortOrder", String.valueOf(sortOrder)); // Integer -> String
            map.put("estimatedMinutes", String.valueOf(estimatedMinutes)); // int -> String
            map.put("isChecked", String.valueOf(false)); // Boolean -> String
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
