package com.ssafy.rawfishs.presentation.websocket.constants;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class WebSocketConstants {
    public static final String MEETING_PARTICIPANT_COUNT_KEY = "meeting:%d:participant-count"; // meeting participant count
    // 회의 채널
    public static final String MEETING_PUBLIC_CHANNEL = "/meetings/"; // public
    public static final String MEETING_PRIVATE_CHANNEL = "/meeting"; // private

    // 에러 채널
    public static final String ERROR_CHANNEL = "/error";

    // 회의 STT redis key
    public static final String MEETING_STT_STREAM_KEY = "meeting:%d:stt:stream"; // 회의 stt redis stream key
    public static final String MEETING_ACTIVE_KEY = "meeting:active";

    // 회의 참가자 redis key
    public static final String USER_CURRENT_MEETING_KEY = "user:%d:current-meeting"; // 사용자가 현재 참가한 미팅
    public static final String MEETING_USER_KEY = "meeting:%d:user:%d"; // 특정 회의의 특정 참가자 정보
    public static final String MEETING_PARTICIPANTS_KEY = "meeting:%d:participants"; // 특정 회의 참가자 목록

    // 회의 참여 코드 redis key
    public static final String MEETING_JOIN_CODE_KEY = "meeting:join-code:%s"; // 참여 코드 -> 회의 ID

    // 발언 대기열 redis key
    public static final String MEETING_QUEUE_KEY = "meeting:%d:queue"; // 특정 회의의 발언 대기열

    // 회의 안건 redis key
    public static final String MEETING_AGENDAS_SEQUENCE_KEY = "meeting:%d:agendas-seq"; // 안건 id 생성용(auto-increment)
    public static final String MEETING_AGENDAS_KEY = "meeting:%d:agendas"; // 특정 회의의 안건 목록
    public static final String MEETING_AGENDA_KEY = "meeting:%d:agenda:%d"; // 특정 회의의 특정 안건 정보

    // 안건 이탈 redis key
    public static final String MEETING_CURRENT_AGENDA_KEY = "meeting:%d:current-agenda";
    public static final String MEETING_OFF_AGENDA_KEY = "meeting:%d:off-topic";
    public static final String MEETING_TIMER_STATE_KEY = "meeting:%d:timer-state";
}
