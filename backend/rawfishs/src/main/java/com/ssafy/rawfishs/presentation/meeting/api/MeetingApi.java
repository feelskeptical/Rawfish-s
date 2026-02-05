package com.ssafy.rawfishs.presentation.meeting.api;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingHistoryDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingReportDto;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;

@Tag(name = "Meeting", description = "미팅 API")
public interface MeetingApi {
    @Operation(summary = "미팅 생성", description = "미팅 생성")
    @ApiResponse(responseCode = "200", description = "미팅 생성 완료",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingCreateDto.Response.class)
            )
    )
    ResponseEntity<?> createMeeting(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody @Valid MeetingCreateDto.Request request
    );

    @Operation(summary = "미팅 참여", description = "참여 코드로 미팅 참여")
    @ApiResponse(responseCode = "200", description = "미팅에 정상적으로 참여 되었습니다.",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingJoinDto.Response.class)
            )
    )
    @GetMapping("/join")
    ResponseEntity<?> joinMeeting(
            @RequestParam("code") String joinCode
    );

    @Operation(summary = "미팅 참여 토큰 발급", description = "미팅 참여 토큰 발급")
    @ApiResponse(responseCode = "200", description = "미팅 참여 토큰 발급 완료",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingJoinDto.JoinResponse.class)
            )
    )
    @PostMapping("/join")
    ResponseEntity<?> joinMeeting(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam("code") String joinCode,
            @RequestBody @Valid MeetingJoinDto.Request request
    );

    @Operation(summary = "미팅 히스토리", description = "사용자의 회의 기록 조회")
    @ApiResponse(responseCode = "200", description = "회의 기록 조회 성공",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingHistoryDto.Item.class)
            )
    )
    @GetMapping("/historys")
    ResponseEntity<?> getMeetingHistory(
            @AuthenticationPrincipal CustomUserDetails userDetails
    );

    @Operation(summary = "회의 직후 리포트 조회", description = "AI 서버의 회의 요약/결정사항/액션아이템 결과를 반환")
    @ApiResponse(responseCode = "200", description = "회의 리포트 조회 성공",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingReportDto.Response.class)
            )
    )
    @GetMapping("/reports/{meetingId}")
    ResponseEntity<?> getMeetingReport(
            @PathVariable("meetingId") Long meetingId
    );

    @Operation(summary = "회의 리포트 조회(저장본)", description = "DB에 저장된 회의 리포트를 반환")
    @ApiResponse(responseCode = "200", description = "회의 리포트 조회 성공",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingReportDto.Response.class)
            )
    )
    @GetMapping("/historys/{meetingId}/report")
    ResponseEntity<?> getMeetingReportFromHistory(
            @PathVariable("meetingId") Long meetingId
    );
}
