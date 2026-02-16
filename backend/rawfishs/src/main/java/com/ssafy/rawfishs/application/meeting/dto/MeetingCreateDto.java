package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.fasterxml.jackson.annotation.JsonFormat;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

import java.time.LocalTime;

public class MeetingCreateDto {
    @Schema(name = "MeetingCreateDto.Request", description = "미팅 생성 요청")
    public record Request(
            @Schema(description = "Meeting title", example = "미팅 제목")
            @NotBlank
            String title,

            @Schema(description = "Meeting description", example = "미팅 설명")
            @NotBlank
            String description,

            @Schema(description = "Host nickname", example = "닉네임")
            @NotBlank
            String nickname
    ) {
        public Meeting toEntity() {
            return Meeting.builder()
                    .title(title)
                    .description(description)
                    .isActive(true)
                    .build();
        }
    }

    @Schema(name = "MeetingCreateDto.Response", description = "미팅 생성 응답")
    public record Response(
            @Schema(description = "Meeting id", example = "1")
            Long meetingId,

            @Schema(description = "Host user id", example = "10")
            Long userId,

            @Schema(description = "Join code", example = "AB12CD34")
            String joinCode,

            @Schema(description = "Host token", example = "eyJhbGciOiJIUzI1NiJ9...")
            String token,

            @Schema(description = "title", example = "미팅 제목")
            String title,

            @Schema(description = "description", example = "미팅 설명")
            String description,

            @Schema(description = "nickname", example = "닉네임")
            String nickname,

            @Schema(description = "participant type", example = "HOST")
            ParticipantType participantType,

            @JsonFormat(pattern = "HH:mm:ss")
            @Schema(description = "meeting start time", example = "18:00:00")
            LocalTime meetingStartTime,

            @JsonFormat(pattern = "HH:mm:ss")
            @Schema(description = "server current time", example = "18:03:42")
            LocalTime serverNow
    ) {
        public static Response of(Meeting meeting, Long hostUserId, String hostNickname, String livekitToken) {
            return new Response(
                    meeting.getId(),
                    hostUserId,
                    meeting.getJoinCode(),
                    livekitToken,
                    meeting.getTitle(),
                    meeting.getDescription(),
                    hostNickname,
                    ParticipantType.HOST,
                    meeting.getCreatedAt().toLocalTime(),
                    LocalTime.now()
            );
        }
    }
}
