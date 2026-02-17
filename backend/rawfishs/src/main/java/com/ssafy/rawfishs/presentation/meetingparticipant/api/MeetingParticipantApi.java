package com.ssafy.rawfishs.presentation.meetingparticipant.api;

import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;

@Tag(name = "Meeting Participant", description = "미팅 참여자 API")
public interface MeetingParticipantApi {
    @Operation(summary = "미팅 참여", description = "참여 코드로 미팅 참여")
    @ApiResponse(responseCode = "200", description = "미팅에 정상적으로 참여 되었습니다.",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingJoinDto.JoinInfoResponse.class)
            )
    )
    @GetMapping("/join")
    ResponseEntity<?> getMeetingJoinInfo(@RequestParam("code") String joinCode);

    @Operation(summary = "미팅 참여 토큰 발급", description = "미팅 참여 토큰 발급")
    @ApiResponse(responseCode = "200", description = "미팅 참여 토큰 발급 완료",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingJoinDto.JoinResponse.class)
            )
    )
    @PostMapping("/join")
    ResponseEntity<?> joinMeeting(@RequestParam("code") String joinCode,
                                  @RequestBody @Valid MeetingJoinDto.Request request,
                                  @AuthenticationPrincipal CustomUserDetails userDetails
    );
}
