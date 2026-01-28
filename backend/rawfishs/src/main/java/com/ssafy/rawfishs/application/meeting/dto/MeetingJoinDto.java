package com.ssafy.rawfishs.application.meeting.dto;

import io.swagger.v3.oas.annotations.media.Schema;

public class MeetingJoinDto {
    @Schema(name = "MeetingJoinDto.Response", description = "미팅 참여 요청")
    public record Response(
            @Schema(description = "Host nickname", example = "HostUser")
            String hostNickname,

            @Schema(description = "Room info", example = "미팅 설명")
            String roomInfo,

            @Schema(description = "Meeting title", example = "미팅 제목")
            String title
    ) {
    }
}
