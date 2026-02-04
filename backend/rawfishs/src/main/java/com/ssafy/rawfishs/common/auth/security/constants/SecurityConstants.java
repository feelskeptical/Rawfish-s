package com.ssafy.rawfishs.common.auth.security.constants;

public class SecurityConstants {
    public static final String[] PUBLIC_ENDPOINTS = {
            "/api/v1/auth/**", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-resources/**",
            "/api/v1/users/check-duplicate", "/ws-connect/**", "/livekit/webhook",
            "/api/v1/meetings/join","/actuator/*", "/actuator/**",  "/meetings/**"
    };
}
