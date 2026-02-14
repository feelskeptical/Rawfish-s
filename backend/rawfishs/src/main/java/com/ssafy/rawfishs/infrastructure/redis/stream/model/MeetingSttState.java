package com.ssafy.rawfishs.infrastructure.redis.stream.model;

public record MeetingSttState(
        String userId,
        String stt,
        String relativeTime
) {
}
