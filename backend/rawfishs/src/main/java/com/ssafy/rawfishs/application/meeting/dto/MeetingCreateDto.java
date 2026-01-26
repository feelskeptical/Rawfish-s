package com.ssafy.rawfishs.application.meeting.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class MeetingCreateDto {
    @Schema(name = "MeetingCreateDto.Request", description = "Create meeting request")
    public record Request(
            @Schema(description = "Meeting title", example = "미팅 이름")
            @NotBlank
            String title,

            @Schema(description = "Host nickname", example = "호스트 이름")
            @NotBlank
            String nickname
    ) {
    }

    @Schema(name = "MeetingCreateDto.Response", description = "Create meeting response")
    public record Response(
            @Schema(description = "Join code", example = "AB12CD34")
            String joinCode,

            @Schema(description = "Room url", example = "wss://livekit.example.com/AB12CD34")
            String roomUrl,

            @Schema(description = "Host token", example = "eyJhbGciOiJIUzI1NiJ9...")
            String token,

            @Schema(description = "title", example = "미팅 이름")
            String title,

            @Schema(description = "nickname", example = "홍길동")
            String nickname
    ) {
    }
}
