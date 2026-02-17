package com.ssafy.rawfishs.infrastructure.meetingreport;

import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.infrastructure.meetingreport.dto.AIMeetingReport;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Slf4j
@Component
public class AiMeetingReportClient {
    private final RestClient restClient;

    public AiMeetingReportClient(RestClient.Builder restClientBuilder,
                                 @Value("${ai.base-url}") String baseUrl) {
        this.restClient = restClientBuilder
                .baseUrl(baseUrl)
                .build();
    }

    public AIMeetingReport.Response getAiMeetingReport(Long meetingId) {
        AIMeetingReport.Response response = restClient.post()
                .uri("/meetings/{meetingId}/minutes", meetingId)
                .retrieve()
                .body(AIMeetingReport.Response.class);

        if (response == null) {
            log.error("[error] AI 회의 리포트를 생성하지 못했습니다. meetingId={}", meetingId);
            throw new BusinessException(ErrorType.AI_MEETING_REPORT_GENERATION_FAILED);
        }

        return response;
    }
}
