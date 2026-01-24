package com.ssafy.rawfishs.application.agenda.dto;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class CreateAgendasDto {
    public record Request(
            String title,
            Integer sortOrder,
            int estimatedMinutes
    ) {
        public Map<String, Object> toMap(Long agendaId) {
            Map<String, Object> map = new HashMap<>();
            map.put("id", String.valueOf(agendaId));
            map.put("title", title);
            map.put("sortOrder", String.valueOf(sortOrder));
            map.put("estimatedMinutes", String.valueOf(estimatedMinutes));
            map.put("isChecked", String.valueOf(false));
            return map;
        }
    }

    public record Response(
            List<AgendaDto> agendas
    ) {
        public static Response of(List<AgendaDto> agendas) {
            return new Response(agendas);
        }
    }

    public record AgendaDto(
            Long id,
            String title,
            boolean isChecked,
            Integer sortOrder,
            int estimatedMinutes
    ) {
        public static AgendaDto of(
                Long id,
                String title,
                boolean isChecked,
                Integer sortOrder,
                int estimatedMinutes
        ) {
            return new AgendaDto(id, title, isChecked, sortOrder, estimatedMinutes);
        }
    }
}
