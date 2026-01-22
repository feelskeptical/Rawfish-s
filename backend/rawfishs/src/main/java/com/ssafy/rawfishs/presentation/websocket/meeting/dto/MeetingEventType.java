package com.ssafy.rawfishs.presentation.websocket.meeting.dto;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum MeetingEventType {
    ENQUEUE("대기열 추가"),
    DEQUEUE("대기열 삭제"),
    GET_QUEUE("대기열 조회")
    ;

    private final String description;
}
