package com.ssafy.rawfishs.application.agenda.dto;

public class UpdateAgendaDto {
    public record Request(
            Long agendaId,
            String title,
            int estimatedMinutes
    ) {
    }
}
