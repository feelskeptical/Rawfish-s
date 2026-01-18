package com.ssafy.rawfishs.application.auth.dto;

import com.ssafy.rawfishs.domain.user.entity.User;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public class SignUpDto {
    @Schema(name = "SignUpDto.Request", description = "회원가입 요청 DTO")
    public record Request(
            @Schema(description = "아이디", example = "exampleId")
            @NotBlank
            String username,

            @Schema(description = "비밀번호", example = "examplePassword")
            @NotBlank
            String password,

            @Schema(description = "이름", example = "홍길동")
            @NotBlank
            String name
    ){
        public User toEntity(String encodedPassword){
            return User.builder()
                    .username(username)
                    .password(encodedPassword)
                    .name(name)
                    .build();
        }
    }
}