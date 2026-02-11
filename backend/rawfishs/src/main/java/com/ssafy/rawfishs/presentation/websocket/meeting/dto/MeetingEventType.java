package com.ssafy.rawfishs.presentation.websocket.meeting.dto;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum MeetingEventType {
    // 회의 정보
    MEETING_INFO_SYNC("회의 정보 조회"),

    // 회의 참여
    MEETING_LEAVE("회의 나가기"),
    MEETING_END("회의 종료"),

    // 회의 참석자
    MEETING_PARTICIPANTS_SYNC("회의 참석자 조회"),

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
    OFF_AGENDA("안건 이탈"),

    // STT
    STT_LIVE("실시간 STT 스크립트"),
    STT_SYNC("STT 히스토리 조회"),

    // 타이머
    TIMER_SYNC("타이머 조회"),
    TIMER_START("타이머 시작"),
    TIMER_STOP("타이머 중단"),
    TIMER_END("타이머 종료"),
    ;

    private final String description;
}
