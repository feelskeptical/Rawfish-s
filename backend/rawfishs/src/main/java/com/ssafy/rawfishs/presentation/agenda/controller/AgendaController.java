package com.ssafy.rawfishs.presentation.agenda.controller;

import com.ssafy.rawfishs.application.agenda.dto.CreateAgendasDto;
import com.ssafy.rawfishs.application.agenda.service.AgendaService;
import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import com.ssafy.rawfishs.common.response.success.SuccessResponse;
import com.ssafy.rawfishs.presentation.agenda.api.AgendaApi;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/meetings/{meetingId}/agendas")
@RequiredArgsConstructor
public class AgendaController implements AgendaApi {
    private final AgendaService agendaService;

    @PostMapping
    public ResponseEntity<?> registerAgendas(
            @RequestBody List<CreateAgendasDto.Request> request,
            @org.springframework.web.bind.annotation.PathVariable Long meetingId,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        CreateAgendasDto.Response response = agendaService.registerAgendas(request, meetingId);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @GetMapping("/{meetingId}")
    public ResponseEntity<?> getAgendas(
            @PathVariable Long meetingId,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails.getUserId();
        return ResponseEntity.ok(SuccessResponse.from(agendaService.getAgendasFromDb(meetingId, userId)));
    }
}
