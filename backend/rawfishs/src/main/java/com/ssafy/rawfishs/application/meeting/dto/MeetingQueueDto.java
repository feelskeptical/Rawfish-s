package com.ssafy.rawfishs.application.meeting.dto;

import java.time.LocalTime;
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
            String name,
            int order,
            LocalTime enqueuedAt
    ){
        public static QueueUserDto of(String name, int order, LocalTime enqueuedAt) {
            return new QueueUserDto(name, order, enqueuedAt);
        }
    }
}
