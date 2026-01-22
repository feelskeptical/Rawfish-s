package com.ssafy.rawfishs.application.agenda.dto;

public class CheckAgendaDto {
    public record Request(
            Long agendaId,
            boolean isChecked
    ) { }
}
