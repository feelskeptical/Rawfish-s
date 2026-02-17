package com.ssafy.rawfishs.presentation.meeting.controller;

import com.ssafy.rawfishs.application.meeting.dto.MeetingHistoryDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingReportDto;
import com.ssafy.rawfishs.application.meeting.service.MeetingInfoService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.presentation.meeting.api.MeetingInfoApi;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/meetings")
@RequiredArgsConstructor
public class MeetingInfoController implements MeetingInfoApi {
    private final MeetingInfoService meetingInfoService;

    @Override
    @GetMapping("/historys")
    public ResponseEntity<?> getMeetingHistory(@AuthenticationPrincipal CustomUserDetails userDetails) {
        List<MeetingHistoryDto.Response> response = meetingInfoService.getMeetingHistory(userDetails.getUserId());
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @GetMapping("/historys/{meetingId}/report")
    public ResponseEntity<?> getMeetingReport(@PathVariable Long meetingId) {
        MeetingReportDto.Response response = meetingInfoService.getMeetingReport(meetingId);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }
}
