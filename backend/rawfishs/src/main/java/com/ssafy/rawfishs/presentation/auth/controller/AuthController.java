package com.ssafy.rawfishs.presentation.auth.controller;

import com.ssafy.rawfishs.application.dto.JwtTokenDto;
import com.ssafy.rawfishs.application.dto.SignInDto;
import com.ssafy.rawfishs.application.dto.SignUpDto;
import com.ssafy.rawfishs.application.service.AuthService;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.common.auth.cookie.util.CookieUtil;
import com.ssafy.rawfishs.presentation.auth.api.AuthApi;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

import static com.ssafy.rawfishs.common.auth.jwt.constant.JwtConstants.*;
import static org.springframework.http.HttpHeaders.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController implements AuthApi {
    private final AuthService authService;

    @Override
    @PostMapping("/sign-up")
    public ResponseEntity<?> signUp(@RequestBody @Valid SignUpDto.Request request) {
        authService.signup(request);
        return ResponseEntity.ok(SuccessResponse.ok());
    }

    @Override
    @PostMapping("/sign-in")
    public ResponseEntity<?> signIn(@RequestBody @Valid SignInDto.Request request) {
        JwtTokenDto jwtTokenDto = authService.signIn(request);
        return buildTokenResponse(jwtTokenDto);
    }

    private static ResponseEntity<?> buildTokenResponse(JwtTokenDto jwtTokenDto) {
        ResponseCookie cookie = CookieUtil.createCookie(REFRESH_TOKEN_COOKIE_KEY, jwtTokenDto.refreshToken(), Duration.ofDays(7).toSeconds());

        return ResponseEntity.ok()
                .header(AUTHORIZATION, ACCESS_TOKEN_HEADER_PREFIX + jwtTokenDto.accessToken())
                .header(SET_COOKIE, cookie.toString())
                .body(SuccessResponse.ok());
    }
}