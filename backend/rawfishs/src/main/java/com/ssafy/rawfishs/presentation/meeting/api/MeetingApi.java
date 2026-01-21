package com.ssafy.rawfishs.presentation.meeting.api;

import com.ssafy.rawfishs.application.dto.MeetingCreateDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;

@Tag(name = "Meeting", description = "Meeting API")
public interface MeetingApi {
    @Operation(summary = "미팅 생성", description = "미팅 생성")
    @ApiResponse(responseCode = "200", description = "미팅 생성 완료",
            content = @Content(
                    mediaType = MediaType.APPLICATION_JSON_VALUE,
                    schema = @Schema(implementation = MeetingCreateDto.Response.class)
            )
    )
    ResponseEntity<?> createMeeting(@RequestBody @Valid MeetingCreateDto.Request request);
}
