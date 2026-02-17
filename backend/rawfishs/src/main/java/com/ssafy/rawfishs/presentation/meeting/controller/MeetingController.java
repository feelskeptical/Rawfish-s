package com.ssafy.rawfishs.presentation.meeting.controller;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.service.MeetingService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.presentation.meeting.api.MeetingApi;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;


@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/meetings")
public class MeetingController implements MeetingApi {
    private final MeetingService meetingService;

    @Override
    @PostMapping
    public ResponseEntity<?> createMeeting(@AuthenticationPrincipal CustomUserDetails userDetails,
                                           @RequestBody @Valid MeetingCreateDto.Request request) {
        MeetingCreateDto.Response response = meetingService.createMeeting(request, userDetails.getUserId());
        return ResponseEntity.ok(SuccessResponse.from(response));
    }
}
