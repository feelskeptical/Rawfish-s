package com.ssafy.rawfishs.presentation.agenda.controller;

import com.ssafy.rawfishs.application.agenda.dto.CreateAgendasDto;
import com.ssafy.rawfishs.application.agenda.service.AgendaService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.presentation.agenda.api.AgendaApi;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/meeting/agendas")
@RequiredArgsConstructor
public class AgendaController implements AgendaApi {
    private final AgendaService agendaService;

    @PostMapping
    public ResponseEntity<?> registerAgendas(
            @RequestBody List<CreateAgendasDto.Request> request,
            Authentication authentication
    ) {
        Long userId = extractUserId(authentication);
        CreateAgendasDto.Response response = agendaService.registerAgendas(request, userId);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    private Long extractUserId(Authentication authentication) {
        CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
        return userDetails.getUserId();
    }
}
