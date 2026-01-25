package com.ssafy.rawfishs.presentation.websocket.meeting.dto;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum MeetingEventType {
    // 발언 대기열
    QUEUE_ADD("발언 대기열 추가"),
    QUEUE_REMOVE("발언 대기열 삭제"),
    QUEUE_SYNC("발언 대기열 조회"),

    // 안건
    AGENDA_SYNC("전체 안건 조회"),
    AGENDA_ADD("안건 추가"),
    AGENDA_UPDATE("안건 수정"),
    AGENDA_REMOVE("안건 삭제"),
    AGENDA_CHECK("안건 체크"),

    // STT
    STT("STT 스크립트"),
    ;

    private final String description;
}
