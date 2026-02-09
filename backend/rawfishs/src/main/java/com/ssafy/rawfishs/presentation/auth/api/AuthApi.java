package com.ssafy.rawfishs.presentation.auth.api;


import com.ssafy.rawfishs.application.auth.dto.SignInDto;
import com.ssafy.rawfishs.application.auth.dto.SignUpDto;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.presentation.swagger.annontation.ApiDocsErrorType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.RequestBody;

@Tag(name = "Auth", description = "인증 관련 API")
public interface AuthApi {
    @Operation(summary = "회원가입", description = "사용자 정보를 등록하는 API")
    @ApiResponse(responseCode = "200", description = "회원가입 성공")
    @ApiDocsErrorType(ErrorType.ALREADY_EXIST_USERNAME)
    ResponseEntity<?> signUp(
            @Parameter(
                    description = "회원 정보",
                    required = true,
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = SignUpDto.Request.class)
                    )
            )
            @RequestBody @Valid SignUpDto.Request request);

    @Operation(summary = "로그인", description = "사용자 로그인 및 JWT 토큰 발급 API")
    @ApiResponse(responseCode = "200", description = "로그인 성공",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(description = "성공 응답 (Access Token은 Authorization 헤더, Refresh Token은 쿠키로 전달됨)")
            )
    )
    @ApiDocsErrorType({ErrorType.INVALID_CREDENTIALS, ErrorType.FAILED_AUTHENTICATION})
    ResponseEntity<?> signIn(
            @Parameter(
                    description = "로그인 정보 (uid, password)",
                    required = true,
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = SignUpDto.Request.class)
                    )
            )
            @RequestBody @Valid SignInDto.Request request);

    @Operation(summary = "토큰 재발급", description = "Refresh Token을 사용하여 새로운 Access Token과 Refresh Token을 발급하는 API")
    @ApiResponse(responseCode = "200", description = "토큰 재발급 성공",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(description = "성공 응답 (Access Token은 Authorization 헤더, Refresh Token은 쿠키로 전달됨)")
            )
    )
    @ApiDocsErrorType(ErrorType.COOKIE_NOT_FOND)
    ResponseEntity<?> reissueToken(
            @Parameter(description = "Refresh Token (쿠키)", required = false)
            @CookieValue(name = "refreshToken", required = false) String refreshToken);

    @Operation(summary = "로그아웃", description = "사용자 로그아웃 및 Refresh Token 삭제 API")
    @ApiResponse(responseCode = "200", description = "로그아웃 성공")
    ResponseEntity<?> signOut(
            @Parameter(description = "Refresh Token (쿠키)", required = false)
            @CookieValue(name = "refreshToken", required = false) String refreshToken, HttpServletResponse response);
}
