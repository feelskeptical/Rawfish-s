package com.ssafy.rawfishs.application.meeting.dto;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;

public class MeetingQueueDto {
    public record Response(
        List<QueueUserDto> users
    ){
        public static Response of(List<QueueUserDto> users) {
            return new Response(users);
        }
    }

    public record QueueUserDto(
            String name, // nickname이 맞는데 API 연결해둬서 일단 수정 불가..
            int order,
            LocalTime enqueuedAt
    ){
        public static QueueUserDto of(String name, int order, Long currentTimeMillis) {
            return new QueueUserDto(
                    name,
                    order,
                    Instant.ofEpochMilli(currentTimeMillis)
                            .atZone(ZoneId.systemDefault())
                            .toLocalTime()
            );
        }
    }
}
