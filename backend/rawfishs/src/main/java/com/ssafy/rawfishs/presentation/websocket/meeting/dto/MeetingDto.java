package com.ssafy.rawfishs.presentation.websocket.meeting.dto;

public class MeetingDto {
    public record Request(
            MeetingEventType eventType,
            Object payload
    ){
        public static Request of(MeetingEventType eventType,Object payload) {
            return new Request(eventType, payload);
        }
    }

    public record Response(
            MeetingEventType eventType,
            Object payload
    ){
        public static Response of(MeetingEventType eventType,Object payload) {
            return new Response(eventType, payload);
        }
    }
}
