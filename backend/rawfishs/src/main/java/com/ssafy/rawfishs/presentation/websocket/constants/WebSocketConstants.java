package com.ssafy.rawfishs.presentation.websocket.constants;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class WebSocketConstants {
    // 회의 채널
    public static final String MEETING_CHANNEL = "/meeting/";

    // 회의 참가자 redis key
    public static final String USER_CURRENT_MEETING_REDIS_KEY = "user:%d:current-meeting"; // 사용자가 현재 참가한 미팅id
    public static final String MEETING_USER_REDIS_KEY = "meeting:%d:user:%d"; // 특정 미팅의 특정 참가자 정보

    // 발언 대기열 redis key
    public static final String MEETING_QUEUE_REDIS_KEY = "meeting:%d:queue"; // 특정 미팅의 발언 대기열
}
