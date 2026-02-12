package com.ssafy.rawfishs.presentation.agenda.controller;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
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

@RequiredArgsConstructor
@RequestMapping("/api/v1/meetings/{meetingId}/agendas")
@RestController
public class AgendaController implements AgendaApi {
    private final AgendaService agendaService;

    @PostMapping
    public ResponseEntity<?> createAgenda(@RequestBody List<CreateAgendasDto.Request> request, @PathVariable Long meetingId) {
        agendaService.createAgenda(request, meetingId);
        return ResponseEntity.ok(SuccessResponse.ok());
    }

    @GetMapping
    public ResponseEntity<?> getAllAgendas(@PathVariable Long meetingId, @AuthenticationPrincipal CustomUserDetails userDetails) {
        AgendasDto.Response response = agendaService.getAllAgendas(meetingId, userDetails.getUserId());
        return ResponseEntity.ok(SuccessResponse.from(response));
    }
}
