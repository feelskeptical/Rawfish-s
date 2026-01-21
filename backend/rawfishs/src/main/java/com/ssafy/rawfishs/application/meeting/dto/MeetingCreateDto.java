package com.ssafy.rawfishs.application.meeting.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class MeetingCreateDto {
    @Schema(name = "MeetingCreateDto.Request", description = "Create meeting request")
    public record Request(
            @Schema(description = "Meeting title", example = "Weekly sync")
            @NotBlank
            String title,

            @Schema(description = "Host name", example = "alice")
            @NotBlank
            String hostName
    ) {
    }

    @Schema(name = "MeetingCreateDto.Response", description = "Create meeting response")
    public record Response(
            @Schema(description = "Meeting id", example = "1")
            Long meetingId,

            @Schema(description = "Join code", example = "AB12CD34")
            String joinCode,

            @Schema(description = "Room name", example = "AB12CD34")
            String roomName,

            @Schema(description = "Room url", example = "wss://livekit.example.com/AB12CD34")
            String roomUrl,

            @Schema(description = "Host token", example = "eyJhbGciOiJIUzI1NiJ9...")
            String token
    ) {
    }
}
