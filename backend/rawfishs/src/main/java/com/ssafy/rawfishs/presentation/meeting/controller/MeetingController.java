package com.ssafy.rawfishs.presentation.meeting.controller;

import com.ssafy.rawfishs.application.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.service.MeetingService;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.presentation.meeting.api.MeetingApi;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/meetings")
@RequiredArgsConstructor
public class MeetingController implements MeetingApi {
    private final MeetingService meetingService;

    @Override
    @PostMapping
    public ResponseEntity<?> createMeeting(@RequestBody @Valid MeetingCreateDto.Request request) {
        MeetingCreateDto.Response response = meetingService.createMeeting(request);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }
}
