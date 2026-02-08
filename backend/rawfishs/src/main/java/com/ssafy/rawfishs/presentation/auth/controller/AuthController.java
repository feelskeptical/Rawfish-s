package com.ssafy.rawfishs.presentation.auth.controller;

import com.ssafy.rawfishs.application.auth.dto.JwtTokenDto;
import com.ssafy.rawfishs.application.auth.dto.SignInDto;
import com.ssafy.rawfishs.application.auth.dto.SignUpDto;
import com.ssafy.rawfishs.application.auth.service.AuthService;
import com.ssafy.rawfishs.common.auth.jwt.JwtConstants;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.common.auth.cookie.util.CookieUtil;
import com.ssafy.rawfishs.presentation.auth.api.AuthApi;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;

import static com.ssafy.rawfishs.common.auth.jwt.JwtConstants.*;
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

    @Override
    @PostMapping("/reissue")
    public ResponseEntity<?> reissueToken(@CookieValue(name = REFRESH_TOKEN_COOKIE_KEY, required = false) String refreshToken) {
        if (refreshToken == null) {
            throw new BusinessException(ErrorType.COOKIE_NOT_FOND);
        }
        JwtTokenDto jwtTokenDto = authService.reissueToken(refreshToken);
        return buildTokenResponse(jwtTokenDto);
    }

    @Override
    @PostMapping("/sign-out")
    public ResponseEntity<?> signOut(@CookieValue(name = JwtConstants.REFRESH_TOKEN_COOKIE_KEY, required = false) String refreshToken,
                                     HttpServletResponse response) {
        authService.signOut(refreshToken, response);
        return ResponseEntity.ok(SuccessResponse.ok());
    }

    public static ResponseEntity<?> buildTokenResponse(JwtTokenDto jwtTokenDto) {
        ResponseCookie cookie = CookieUtil.createCookie(REFRESH_TOKEN_COOKIE_KEY, jwtTokenDto.refreshToken(), Duration.ofDays(7).toSeconds());

        return ResponseEntity.ok()
                .header(AUTHORIZATION, ACCESS_TOKEN_HEADER_PREFIX + jwtTokenDto.accessToken())
                .header(SET_COOKIE, cookie.toString())
                .body(SuccessResponse.ok());
    }

    public static ResponseEntity<?> buildTokenResponse(JwtTokenDto jwtTokenDto, Object body) {
        ResponseCookie cookie = CookieUtil.createCookie(REFRESH_TOKEN_COOKIE_KEY, jwtTokenDto.refreshToken(), Duration.ofDays(7).toSeconds());

        return ResponseEntity.ok()
                .header(AUTHORIZATION, ACCESS_TOKEN_HEADER_PREFIX + jwtTokenDto.accessToken())
                .header(SET_COOKIE, cookie.toString())
                .body(body);
    }
}
