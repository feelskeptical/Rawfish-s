package com.ssafy.rawfishs.application.auth.service;

import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;

import static com.ssafy.rawfishs.common.auth.jwt.JwtConstants.*;

@Service
@RequiredArgsConstructor
public class RefreshTokenService {
    private final RedisOperator redisOperator;

    @Value("${jwt.refresh-expiration}")
    private long refreshExpiration;

    public void save(Long userId, String refreshToken) {
        String key = getRefreshTokenKey(userId);
        redisOperator.set(key, refreshToken, Duration.ofSeconds(refreshExpiration));
    }

    public void delete(Long userId) {
        String key = getRefreshTokenKey(userId);
        redisOperator.delete(key);
    }

    public boolean existsByUserId(Long userId) {
        String key = getRefreshTokenKey(userId);
        return redisOperator.containsKey(key);
    }

    private String getRefreshTokenKey(Long userId) {
        return REFRESH_TOKEN_REDIS_KEY_PREFIX + userId;
    }
}