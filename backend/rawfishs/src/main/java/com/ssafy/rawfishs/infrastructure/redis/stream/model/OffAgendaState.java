package com.ssafy.rawfishs.infrastructure.redis.stream.model;

public record OffAgendaState(
        String topic,
        String leavedAt,
        String reason,
        String alertMessage
) {
}