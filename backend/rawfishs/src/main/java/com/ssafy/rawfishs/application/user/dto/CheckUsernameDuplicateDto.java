package com.ssafy.rawfishs.application.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;

public class CheckUsernameDuplicateDto {

    @Schema(name = "CheckUsernameDuplicateDto.Response", description = "아이디 중복 확인 응답 DTO")
    public record Response(
            @Schema(description = "아이디 중복 여부", example = "true")
            boolean isDuplicate
    ){
        public static Response of(boolean isDuplicate){
            return new Response(isDuplicate);
        }
    }
}
