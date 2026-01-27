package com.ssafy.rawfishs.common.auth.jwt;

import com.ssafy.rawfishs.common.auth.security.userdetails.GuestDetailsServiceImpl;
import com.ssafy.rawfishs.common.auth.security.userdetails.UserDetailsServiceImpl;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.user.type.UserType;
import io.jsonwebtoken.ExpiredJwtException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import static com.ssafy.rawfishs.common.auth.jwt.JwtConstants.ACCESS_TOKEN_HEADER_PREFIX;
import static com.ssafy.rawfishs.domain.user.type.UserType.GUEST;

@Slf4j
@RequiredArgsConstructor
@Component
public class JwtTokenAuthenticator {
    private final JwtProvider jwtProvider;
    private final UserDetailsServiceImpl userDetailsService;
    private final GuestDetailsServiceImpl guestDetailsService;

    public Authentication attemptAuthentication(String authHeader){
        if (isNotValidAuthHeader(authHeader)) {
            throw new AuthenticationCredentialsNotFoundException(ErrorType.FAILED_AUTHENTICATION.getMessage());
        }
        String accessToken = resolveAccessToken(authHeader);
        return authenticate(accessToken);
    }

    private boolean isNotValidAuthHeader(String authHeader) {
        return authHeader == null || !authHeader.startsWith(ACCESS_TOKEN_HEADER_PREFIX);
    }

    private String resolveAccessToken(String authHeader) {
        String accessToken = resolveToken(authHeader);

        if (jwtProvider.isExpired(accessToken)) {
            throw new ExpiredJwtException(null, null, "");
        }
        return accessToken;
    }

    private String resolveToken(String authHeader) {
        if (StringUtils.hasText(authHeader) && authHeader.startsWith(ACCESS_TOKEN_HEADER_PREFIX)) {
            return authHeader.substring(ACCESS_TOKEN_HEADER_PREFIX.length());
        }
        return "";
    }

    private Authentication authenticate(String accessToken) {
        String userId = String.valueOf(jwtProvider.getUserId(accessToken));
        String userType = String.valueOf(jwtProvider.getUserType(accessToken));

        UserDetails userDetails = GUEST.name().equals(userType) ?
                guestDetailsService.loadUserByUsername(userId)
                : userDetailsService.loadUserByUsername(userId);

        return new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities());
    }
}
