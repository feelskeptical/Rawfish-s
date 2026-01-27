package com.ssafy.rawfishs.common.auth.jwt;


import com.ssafy.rawfishs.application.auth.dto.JwtTokenDto;
import com.ssafy.rawfishs.application.auth.service.RefreshTokenService;
import com.ssafy.rawfishs.common.auth.cookie.util.CookieUtil;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.user.type.UserType;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import static com.ssafy.rawfishs.common.auth.jwt.JwtConstants.*;

@Component
@RequiredArgsConstructor
public class JwtHelper {
    private final JwtProvider jwtProvider;
    private final RefreshTokenService refreshTokenService;

    public JwtTokenDto createToken(Long userId, String username, String userType) {
        String accessToken = jwtProvider.createAccessToken(username, userId, userType);
        String refreshToken = jwtProvider.createRefreshToken(username, userId, userType);

        refreshTokenService.save(userId, refreshToken);
        return JwtTokenDto.of(accessToken,refreshToken);
    }

    public JwtTokenDto reissueToken(String refreshToken) {
        Long userId = jwtProvider.getUserId(refreshToken);

        if (!refreshTokenService.existsByUserId(userId)) {
            throw new BusinessException(ErrorType.INVALID_ACCESS_TOKEN);
        }
        refreshTokenService.delete(userId);

        String username = jwtProvider.getUsername(refreshToken);
        String userType = jwtProvider.getUserType(refreshToken);

        String newAccessToken = jwtProvider.createAccessToken(username, userId, userType);
        String newRefreshToken = jwtProvider.createRefreshToken(username, userId, userType);

        refreshTokenService.save(userId, newRefreshToken);

        return JwtTokenDto.of(newAccessToken, newRefreshToken);
    }

    public void deleteRefreshToken(String refreshToken, HttpServletResponse response) {
        Long userId = jwtProvider.getUserId(refreshToken);
        CookieUtil.deleteCookie(REFRESH_TOKEN_COOKIE_KEY, response);
        refreshTokenService.delete(userId);
    }
}
