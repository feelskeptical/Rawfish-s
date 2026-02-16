package com.ssafy.rawfishs.application.meeting.dto;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.fasterxml.jackson.annotation.JsonFormat;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

import java.time.LocalTime;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.PARTICIPANT;

public class MeetingJoinDto {
    @Schema(name = "MeetingJoinDto.Request", description = "미팅 참여 요청")
    public record Request(
            @Schema(description = "Participant nickname", example = "길동이")
            @NotBlank
            String nickname
    ) {
    }

    @Schema(name = "MeetingJoinDto.JoinInfoResponse", description = "미팅 참여 미팅 정보 조회 응답")
    public record JoinInfoResponse(
            @Schema(description = "Host nickname", example = "HostUser")
            String hostNickname,

            @Schema(description = "Meeting description", example = "미팅 설명")
            String description,

            @Schema(description = "Meeting title", example = "미팅 제목")
            String title
    ) {
        public static JoinInfoResponse of(String hostNickname, Meeting meeting) {
            return new MeetingJoinDto.JoinInfoResponse(
                    hostNickname,
                    meeting.getDescription(),
                    meeting.getTitle()
            );
        }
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
            ParticipantType participantType,

            @JsonFormat(pattern = "HH:mm:ss")
            @Schema(description = "meeting start time", example = "18:00:00")
            LocalTime meetingStartTime,

            @JsonFormat(pattern = "HH:mm:ss")
            @Schema(description = "server current time", example = "18:03:42")
            LocalTime serverNow
    ) {
        public static JoinResponse of(Meeting meeting, Long joinUserId, String livekitToken) {
            return new JoinResponse(
                    meeting.getId(),
                    joinUserId,
                    livekitToken,
                    PARTICIPANT,
                    meeting.getCreatedAt().toLocalTime(),
                    LocalTime.now()
            );
        }

    }
}
