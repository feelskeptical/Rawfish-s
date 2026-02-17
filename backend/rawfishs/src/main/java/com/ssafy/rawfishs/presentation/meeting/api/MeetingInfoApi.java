package com.ssafy.rawfishs.presentation.meeting.api;

import com.ssafy.rawfishs.application.meeting.dto.MeetingHistoryDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingReportDto;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@Tag(name = "Meeting Info", description = "미팅 정보 API")
public interface MeetingInfoApi {
    @Operation(summary = "미팅 히스토리", description = "사용자의 회의 기록 조회")
    @ApiResponse(responseCode = "200", description = "회의 기록 조회 성공",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingHistoryDto.Response.class)
            )
    )
    @GetMapping("/historys")
    ResponseEntity<?> getMeetingHistory(@AuthenticationPrincipal CustomUserDetails userDetails);

    @Operation(summary = "회의 리포트 조회(저장본)", description = "DB에 저장된 회의 리포트를 반환")
    @ApiResponse(responseCode = "200", description = "회의 리포트 조회 성공",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingReportDto.Response.class)
            )
    )
    @GetMapping("/historys/{meetingId}/report")
    ResponseEntity<?> getMeetingReport(@PathVariable("meetingId") Long meetingId);
}
