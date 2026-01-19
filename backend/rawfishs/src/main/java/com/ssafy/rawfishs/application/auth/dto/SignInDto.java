package com.ssafy.rawfishs.application.auth.dto;


import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class SignInDto {
    @Schema(name = "SignInDto.Request", description = "로그인 요청 DTO")
    public record Request(
            @Schema(description = "아이디", example = "exampleId")
            @NotBlank
            String username,

            @Schema(description = "비밀번호", example = "examplePassword")
            @NotBlank
            String password
    ){
    }
}