package com.ssafy.rawfishs.application.meeting.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class MeetingJoinDto {
    @Schema(name = "MeetingJoinDto.Request", description = "미팅 참여 요청")
    public record Request(
            @Schema(description = "Join code", example = "AB12CD34")
            @NotBlank
            String joinCode,

            @Schema(description = "Participant nickname", example = "닉네임")
            @NotBlank
            String nickname,

            @Schema(description = "Guest join flag", example = "true")
            boolean isGuest
    ) {
    }

    @Schema(name = "MeetingJoinDto.Response", description = "미팅 참여 요청")
    public record Response(
            @Schema(description = "Meeting id", example = "1")
            Long meetingId,

            @Schema(description = "Participant user id", example = "10")
            Long userId,

            @Schema(description = "Join code", example = "AB12CD34")
            String joinCode,

            @Schema(description = "Participant token", example = "eyJhbGciOiJIUzI1NiJ9...")
            String token,

            @Schema(description = "title", example = "미팅 제목")
            String title,

            @Schema(description = "description", example = "미팅 설명")
            String description,

            @Schema(description = "nickname", example = "미팅 닉네임")
            String nickname,

            @Schema(description = "Guest join flag", example = "true")
            boolean isGuest
    ) {
    }
}
