package com.ssafy.rawfishs.application.meeting.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class MeetingJoinDto {
    @Schema(name = "MeetingJoinDto.Request", description = "Join meeting request")
    public record Request(
            @Schema(description = "Join code", example = "AB12CD34")
            @NotBlank
            String joinCode,

            @Schema(description = "Participant nickname", example = "GuestUser")
            @NotBlank
            String nickname,

            @Schema(description = "Guest join flag", example = "true")
            boolean isGuest
    ) {
    }

    @Schema(name = "MeetingJoinDto.Response", description = "Join meeting response")
    public record Response(
            @Schema(description = "Meeting id", example = "1")
            Long meetingId,

            @Schema(description = "Participant user id", example = "10")
            Long userId,

            @Schema(description = "Join code", example = "AB12CD34")
            String joinCode,

            @Schema(description = "Participant token", example = "eyJhbGciOiJIUzI1NiJ9...")
            String token,

            @Schema(description = "title", example = "Team Sync")
            String title,

            @Schema(description = "description", example = "Weekly alignment and planning")
            String description,

            @Schema(description = "nickname", example = "GuestUser")
            String nickname,

            @Schema(description = "Guest join flag", example = "true")
            boolean isGuest
    ) {
    }
}
