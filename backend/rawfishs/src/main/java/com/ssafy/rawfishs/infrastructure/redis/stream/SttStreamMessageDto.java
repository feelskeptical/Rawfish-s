package com.ssafy.rawfishs.infrastructure.redis.stream;

import java.time.LocalTime;

public record SttStreamMessageDto(
        String name,
        String stt,
        LocalTime createdAt
) {}
