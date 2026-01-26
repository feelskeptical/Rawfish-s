package com.ssafy.rawfishs.application.agenda.dto;

public class DeleteAgendaDto {
    public record Request(
            Long agendaId
    ) { }
}
