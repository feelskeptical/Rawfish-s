package com.ssafy.rawfishs.application.meeting.dto;

import java.time.LocalTime;
import java.util.List;

public class SttMessagesDto {
    public record Response(
            List<SttMessageDto> scripts
    ) {
        public static Response of(List<SttMessageDto> scripts) {
            return new Response(scripts);
        }
    }

    public record SttMessageDto(
            String name,
            String stt,
            String spokenAt
    ) {
        public static SttMessageDto of(String name, String stt, String spokenAt) {
            return new SttMessageDto(name, stt, spokenAt);
        }
    }
}
