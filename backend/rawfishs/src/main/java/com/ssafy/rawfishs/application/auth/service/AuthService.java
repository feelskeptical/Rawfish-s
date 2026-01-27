package com.ssafy.rawfishs.application.auth.service;

import com.ssafy.rawfishs.application.auth.dto.JwtTokenDto;
import com.ssafy.rawfishs.application.auth.dto.SignInDto;
import com.ssafy.rawfishs.application.auth.dto.SignUpDto;
import com.ssafy.rawfishs.common.auth.cookie.util.CookieUtil;
import com.ssafy.rawfishs.common.auth.jwt.JwtConstants;
import com.ssafy.rawfishs.common.auth.jwt.JwtHelper;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.domain.user.type.UserType;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.ssafy.rawfishs.domain.user.type.UserType.USER;

@RequiredArgsConstructor
@Service
public class AuthService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtHelper jwtHelper;

    @Transactional
    public void signup(SignUpDto.Request request) {
        if (userRepository.existsByUsername(request.username())) {
            throw new BusinessException(ErrorType.ALREADY_EXIST_USERNAME);
        }

        String encodedPassword = passwordEncoder.encode(request.password());
        User user = request.toEntity(encodedPassword);
        userRepository.save(user);
    }

    @Transactional(readOnly = true)
    public JwtTokenDto signIn(SignInDto.Request request) {
        User user = userRepository.findByUsername(request.username())
                .orElseThrow(() -> new BusinessException(ErrorType.INVALID_CREDENTIALS));

        if (!passwordEncoder.matches(request.password(), user.getPassword())) {
            throw new BusinessException(ErrorType.FAILED_AUTHENTICATION);
        }

        return jwtHelper.createToken(user.getId(), user.getUsername(), USER.name());
    }

    public JwtTokenDto reissueToken(String refreshToken) {
        return jwtHelper.reissueToken(refreshToken);
    }

    public void signOut(String refreshToken, HttpServletResponse response) {
        jwtHelper.deleteRefreshToken(refreshToken, response);
        CookieUtil.deleteCookie(JwtConstants.REFRESH_TOKEN_COOKIE_KEY, response);
    }
}
