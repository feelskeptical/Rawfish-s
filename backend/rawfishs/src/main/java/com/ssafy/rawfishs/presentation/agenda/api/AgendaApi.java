package com.ssafy.rawfishs.presentation.agenda.api;

import com.ssafy.rawfishs.application.agenda.dto.CreateAgendasDto;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.List;

@Tag(name = "Agenda", description = "Agenda APIs")
public interface AgendaApi {
    @Operation(summary = "아젠다 등록", description = "현재 미팅의 아젠다를 redis에 저장합니다.")
    @ApiResponse(responseCode = "200", description = "아젠다 등록 완료")
    ResponseEntity<?> registerAgendas(
            @RequestBody List<CreateAgendasDto.Request> request,
            @PathVariable Long meetingId,
            @Parameter(hidden = true) @AuthenticationPrincipal CustomUserDetails userDetails
    );

    @Operation(summary = "아젠다 전체 조회", description = "미팅에 대한 아젠다를 DB에서 전체 조회합니다.")
    @ApiResponse(responseCode = "200", description = "아젠다 전체 조회 완료")
    ResponseEntity<?> getAgendas(
            @Parameter(description = "미팅 ID") @PathVariable Long meetingId,
            @Parameter(hidden = true) @AuthenticationPrincipal CustomUserDetails userDetails
    );
}
