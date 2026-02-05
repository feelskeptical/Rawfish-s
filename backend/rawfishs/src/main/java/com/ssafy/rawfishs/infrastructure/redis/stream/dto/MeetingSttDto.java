package com.ssafy.rawfishs.infrastructure.redis.stream.dto;

public record MeetingSttDto(
        String userId,
        String stt,
        String relativeTime
) {
}
