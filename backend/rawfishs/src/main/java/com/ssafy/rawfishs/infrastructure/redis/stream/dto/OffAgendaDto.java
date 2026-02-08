package com.ssafy.rawfishs.infrastructure.redis.stream.dto;

public record OffAgendaDto(
        String topic,
        String leavedAt,
        String reason,
        String alertMessage
) {
}