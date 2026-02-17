package com.ssafy.rawfishs.presentation.meetingparticipant.controller;

import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.application.meeting.service.MeetingParticipantService;
import com.ssafy.rawfishs.common.auth.jwt.JwtHelper;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.auth.util.AuthResponseUtil;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.presentation.meetingparticipant.api.MeetingParticipantApi;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RequiredArgsConstructor
@RequestMapping("/api/v1/meetings")
@RestController
public class MeetingParticipantController implements MeetingParticipantApi {
    private final MeetingParticipantService meetingParticipantService;
    private final JwtHelper jwtHelper;

    @Override
    @GetMapping("/join")
    public ResponseEntity<?> getMeetingJoinInfo(@RequestParam("code") String joinCode) {
        MeetingJoinDto.JoinInfoResponse response = meetingParticipantService.getMeetingJoinInfo(joinCode);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @PostMapping("/join")
    public ResponseEntity<?> joinMeeting(@RequestParam("code") String joinCode,
                                         @RequestBody @Valid MeetingJoinDto.Request request,
                                         @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        boolean isGuest = userDetails == null;
        Long userId = isGuest ? null : userDetails.getUserId();

        MeetingJoinDto.JoinResponse response = meetingParticipantService.joinMeeting(joinCode, request, userId, isGuest);

        if (isGuest) {
            return AuthResponseUtil.buildTokenResponse(
                    jwtHelper.createGuestToken(response.userId(), request.nickname()),
                    SuccessResponse.from(response)
            );
        }

        return ResponseEntity.ok(SuccessResponse.from(response));
    }
}
