package com.ssafy.rawfishs.domain.meeting.model;

public record MeetingQueueState(
        Long userId,
        Long currentTimeMillis
) {
}
