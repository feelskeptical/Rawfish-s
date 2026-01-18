package com.ssafy.rawfishs.common.auth.jwt.helper;


import com.ssafy.rawfishs.application.dto.JwtTokenDto;
import com.ssafy.rawfishs.application.service.RefreshTokenService;
import com.ssafy.rawfishs.common.auth.cookie.util.CookieUtil;
import com.ssafy.rawfishs.common.auth.jwt.provider.JwtProvider;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import static com.ssafy.rawfishs.common.auth.jwt.constant.JwtConstants.*;

@Component
@RequiredArgsConstructor
public class JwtHelper {
    private final JwtProvider jwtProvider;
    private final RefreshTokenService refreshTokenService;

    public JwtTokenDto createToken(Long userId, String username) {
        String accessToken = jwtProvider.createAccessToken(username, userId);
        String refreshToken = jwtProvider.createRefreshToken(username, userId);

        refreshTokenService.save(userId, refreshToken);

        return JwtTokenDto.of(accessToken,refreshToken);
    }

    public JwtTokenDto reissueToken(String refreshToken) {
        Long userId = jwtProvider.getUserId(refreshToken);

        if (!refreshTokenService.existsByUserId(userId)) {
            throw new BusinessException(ErrorType.INVALID_TOKEN);
        }
        refreshTokenService.delete(userId);

        String username = jwtProvider.getUsername(refreshToken);
        String newAccessToken = jwtProvider.createAccessToken(username, userId);
        String newRefreshToken = jwtProvider.createRefreshToken(username, userId);

        refreshTokenService.save(userId, newRefreshToken);

        return JwtTokenDto.of(newAccessToken, newRefreshToken);
    }

    public void deleteRefreshToken(String refreshToken, HttpServletResponse response) {
        Long userId = jwtProvider.getUserId(refreshToken);
        CookieUtil.deleteCookie(REFRESH_TOKEN_COOKIE_KEY, response);
        refreshTokenService.delete(userId);
    }
}
