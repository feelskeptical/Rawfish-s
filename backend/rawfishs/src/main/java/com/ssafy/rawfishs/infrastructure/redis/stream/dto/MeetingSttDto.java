package com.ssafy.rawfishs.infrastructure.redis.stream.dto;

public record MeetingSttDto(
        Long userId,
        String stt,
        String relativeTime
) {
}
