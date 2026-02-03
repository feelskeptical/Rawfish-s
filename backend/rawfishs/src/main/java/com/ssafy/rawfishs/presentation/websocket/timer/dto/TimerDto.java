package com.ssafy.rawfishs.presentation.websocket.timer.dto;

import java.time.LocalDateTime;

public class TimerDto {
    public record StartRequest(
            long durationSeconds
    ) {
        public static StartRequest of(long durationSeconds) {
            return new StartRequest(durationSeconds);
        }
    }

    public record Message(
            LocalDateTime startedAt,
            LocalDateTime endsAt,
            long durationSeconds
    ) {
        public static Message of(LocalDateTime startedAt, LocalDateTime endsAt, long durationSeconds) {
            return new Message(startedAt, endsAt, durationSeconds);
        }
    }

    public record SyncPayload(
            long durationSeconds,
            String serverNow,
            String serverStartAt,
            boolean active
    ) {
        public static SyncPayload of(long durationSeconds, String serverNow, String serverStartAt, boolean active) {
            return new SyncPayload(durationSeconds, serverNow, serverStartAt, active);
        }
    }

    public record State(
            LocalDateTime startedAt,
            LocalDateTime endsAt,
            long durationSeconds,
            boolean active
    ) {
        public static State of(LocalDateTime startedAt, LocalDateTime endsAt, long durationSeconds, boolean active) {
            return new State(startedAt, endsAt, durationSeconds, active);
        }
    }
}
