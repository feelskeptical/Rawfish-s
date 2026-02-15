package com.ssafy.rawfishs.common.auth.security.filter;

import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import com.ssafy.rawfishs.common.response.error.ErrorResponse;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.security.SignatureException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Component
@RequiredArgsConstructor
public class JwtExceptionFilter extends OncePerRequestFilter {
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain) throws ServletException, IOException {
        try {
            filterChain.doFilter(request, response);
        }catch (AuthenticationCredentialsNotFoundException e){
            setJwtExceptionResponse(response, ErrorType.FAILED_AUTHENTICATION);
        } catch (ExpiredJwtException e) {
            setJwtExceptionResponse(response, ErrorType.EXPIRED_ACCESS_TOKEN);
        } catch (MalformedJwtException e) {
            setJwtExceptionResponse(response, ErrorType.MALFORMED_ACCESS_TOKEN);
        } catch (SignatureException e) {
            setJwtExceptionResponse(response, ErrorType.INVALID_ACCESS_TOKEN);
        } catch (JwtException e) {
            setJwtExceptionResponse(response, ErrorType.UNKNOWN_TOKEN_ERROR);
        }
    }

    private void setJwtExceptionResponse(HttpServletResponse response, BaseErrorType errorType) throws IOException {
        ErrorResponse errorResponse = ErrorResponse.from(errorType);
        String messageBody = objectMapper.writeValueAsString(errorResponse);

        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(messageBody);
    }
}