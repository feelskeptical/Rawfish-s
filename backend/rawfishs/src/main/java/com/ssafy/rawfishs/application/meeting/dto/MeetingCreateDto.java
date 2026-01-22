package com.ssafy.rawfishs.application.meeting.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class MeetingCreateDto {
    @Schema(name = "MeetingCreateDto.Request", description = "Create meeting request")
    public record Request(
            @Schema(description = "Meeting title", example = "Team Sync")
            @NotBlank
            String title,

            @Schema(description = "Meeting description", example = "Weekly alignment and planning")
            @NotBlank
            String description,

            @Schema(description = "Host nickname", example = "HostUser")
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

            @Schema(description = "title", example = "Team Sync")
            String title,

            @Schema(description = "description", example = "Weekly alignment and planning")
            String description,

            @Schema(description = "nickname", example = "HostUser")
            String nickname
    ) {
    }
}
