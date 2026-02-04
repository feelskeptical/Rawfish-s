package com.ssafy.rawfishs.presentation.meeting.controller;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingReportDto;
import com.ssafy.rawfishs.application.meeting.service.MeetingService;
import com.ssafy.rawfishs.common.auth.jwt.JwtHelper;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.domain.user.type.UserType;
import com.ssafy.rawfishs.presentation.auth.controller.AuthController;
import com.ssafy.rawfishs.presentation.meeting.api.MeetingApi;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;


@RestController
@RequestMapping("/api/v1/meetings")
@RequiredArgsConstructor
public class MeetingController implements MeetingApi {
    private final MeetingService meetingService;
    private final JwtHelper jwtHelper;

    @Override
    @PostMapping
    public ResponseEntity<?> createMeeting(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody @Valid MeetingCreateDto.Request request
    ) {
        MeetingCreateDto.Response response = meetingService.createMeeting(
                request,
                userDetails.getUserId(),
                userDetails.getUsername()
        );
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @GetMapping("/join")
    public ResponseEntity<?> joinMeeting(
            @RequestParam("code") String joinCode
    ) {
        MeetingJoinDto.Response response = meetingService.getMeetingJoinInfo(joinCode);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @PostMapping("/join")
    public ResponseEntity<?> joinMeeting(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam("code") String joinCode,
            @RequestBody @Valid MeetingJoinDto.Request request
    ) {
        boolean isGuest = userDetails == null;
        Long userId = isGuest ? null : userDetails.getUserId();

        MeetingJoinDto.JoinResponse response = meetingService.joinMeeting(joinCode, request, userId, isGuest);
        if (!isGuest) {
            return ResponseEntity.ok(SuccessResponse.from(response));
        }

        return AuthController.buildTokenResponse(
                jwtHelper.createToken(response.userId(), request.nickname(), UserType.GUEST.name()),
                SuccessResponse.from(response)
        );
    }

    @Override
    @GetMapping("/historys")
    public ResponseEntity<?> getMeetingHistory(
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails.getUserId();
        return ResponseEntity.ok(SuccessResponse.from(meetingService.getMeetingHistory(userId)));
    }

    @Override
    @GetMapping("/reports/{meetingId}")
    public ResponseEntity<?> getMeetingReport(
            @PathVariable("meetingId") Long meetingId
    ) {
        MeetingReportDto.Response response = meetingService.getMeetingReport(meetingId);
        return ResponseEntity.ok(response);
    }

    @Override
    @GetMapping("/historys/{meetingId}/report")
    public ResponseEntity<?> getMeetingReportFromHistory(
            @PathVariable("meetingId") Long meetingId
    ) {
        MeetingReportDto.Response response = meetingService.getMeetingReportFromDb(meetingId);
        return ResponseEntity.ok(response);
    }
}
