package com.ssafy.rawfishs.common.auth.util;

import com.ssafy.rawfishs.application.auth.dto.JwtTokenDto;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;

import java.time.Duration;

import static com.ssafy.rawfishs.common.auth.jwt.JwtConstants.ACCESS_TOKEN_HEADER_PREFIX;
import static com.ssafy.rawfishs.common.auth.jwt.JwtConstants.REFRESH_TOKEN_COOKIE_KEY;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.http.HttpHeaders.SET_COOKIE;

public class AuthResponseUtil {

    public static ResponseEntity<?> buildTokenResponse(JwtTokenDto jwtTokenDto, Object body) {
        ResponseCookie cookie = CookieUtil.createCookie(REFRESH_TOKEN_COOKIE_KEY, jwtTokenDto.refreshToken(), Duration.ofDays(7).toSeconds());

        return ResponseEntity.ok()
                .header(AUTHORIZATION, ACCESS_TOKEN_HEADER_PREFIX + jwtTokenDto.accessToken())
                .header(SET_COOKIE, cookie.toString())
                .body(body);
    }
}
