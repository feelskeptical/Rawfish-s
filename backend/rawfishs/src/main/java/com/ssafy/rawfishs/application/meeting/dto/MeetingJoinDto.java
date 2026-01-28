package com.ssafy.rawfishs.application.meeting.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class MeetingJoinDto {
    @Schema(name = "MeetingJoinDto.Request", description = "미팅 참여 요청")
    public record Request(
            @Schema(description = "Participant nickname", example = "닉네임")
            @NotBlank
            String nickname
    ) {
    }

    @Schema(name = "MeetingJoinDto.Response", description = "미팅 참여 요청")
    public record Response(
            @Schema(description = "Meeting id", example = "1")
            Long meetingId,

            @Schema(description = "Participant token", example = "eyJhbGciOiJIUzI1NiJ9...")
            String token,

            @Schema(description = "Participant user id", example = "10")
            Long userId
    ) {
    }
}
