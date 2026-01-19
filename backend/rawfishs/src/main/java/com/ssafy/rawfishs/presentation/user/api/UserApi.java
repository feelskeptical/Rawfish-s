package com.ssafy.rawfishs.presentation.user.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestParam;

@Tag(name = "User", description = "사용자 관련 API")
public interface UserApi {
    @Operation(summary = "아이디 중복 확인", description = "아이디 중복 확인 API")
    @ApiResponse(responseCode = "200", description = "아이디 중복 확인 성공")
   ResponseEntity<?> checkDuplicateUsername(
           @Parameter(
                   description = "사용자",
                   required = true
           )
           @RequestParam(required = true) String username);
}
