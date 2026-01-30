package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class MeetingJoinDto {
    @Schema(name = "MeetingJoinDto.Request", description = "미팅 참여 요청")
    public record Request(
            @Schema(description = "Participant nickname", example = "길동이")
            @NotBlank
            String nickname
    ) {
    }

    @Schema(name = "MeetingJoinDto.Response", description = "미팅 참여 미팅 정보 조회 응답")
    public record Response(
            @Schema(description = "Host nickname", example = "HostUser")
            String hostNickname,

            @Schema(description = "Meeting description", example = "미팅 설명")
            String description,

            @Schema(description = "Meeting title", example = "미팅 제목")
            String title
    ) {
    }

    @Schema(name = "MeetingJoinDto.JoinResponse", description = "미팅 참여 응답")
    public record JoinResponse(
            @Schema(description = "Meeting id", example = "1")
            Long meetingId,

            @Schema(description = "User id", example = "10")
            Long userId,

            @Schema(description = "LiveKit token", example = "eyJhbGciOiJIUzI1NiJ9...")
            String token,

            @Schema(description = "participant type", example = "PARTICIPANT")
            ParticipantType participantType
    ) {
    }
}
