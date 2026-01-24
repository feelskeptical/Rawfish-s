package com.ssafy.rawfishs.presentation.websocket.constants;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class WebSocketConstants {
    // 회의 채널
    public static final String MEETING_CHANNEL = "/meetings/";

    // 회의 참가자 redis key
    public static final String USER_MEETING_REDIS_KEY = "user:%d:meeting"; // 사용자가 현재 참가한 미팅id
    public static final String MEETING_USER_REDIS_KEY = "meeting:%d:user:%d"; // 특정 미팅의 특정 참가자 정보

    // 발언 대기열 redis key
    public static final String MEETING_QUEUE_REDIS_KEY = "meeting:%d:queue"; // 특정 미팅의 발언 대기열

    // 회의 안건 redis key
    public static final String MEETING_AGENDAS_SEQUENCE_REDIS_KEY = "meeting:%d:agendas-seq"; // 안건 id 생성용(auto-increment)
    public static final String MEETING_AGENDAS_REDIS_KEY = "meeting:%d:agendas"; // 특정 미팅의 안건
    public static final String MEETING_AGENDA_REDIS_KEY = "meeting:%d:agenda:%d"; // 특정 미팅의 특정 안건 정보
}
