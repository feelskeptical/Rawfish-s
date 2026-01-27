package com.ssafy.rawfishs.application.agenda.dto;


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
        public static AgendasDto.AgendaDto of(Long id, String title, boolean isChecked, Integer sortOrder, int estimatedMinutes) {
            return new AgendasDto.AgendaDto(id,title,isChecked,sortOrder,estimatedMinutes);
        }
    }
}
