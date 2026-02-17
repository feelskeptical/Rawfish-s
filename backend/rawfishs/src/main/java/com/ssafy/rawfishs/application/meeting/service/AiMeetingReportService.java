package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.infrastructure.meetingreport.AiMeetingReportClient;
import com.ssafy.rawfishs.infrastructure.meetingreport.dto.AIMeetingReport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Map;

@RequiredArgsConstructor
@Service
public class AiMeetingReportService {
    private final AiMeetingReportClient aiMeetingReportClient;

    public void requestAndApplyMeetingReport(Map<Long, Agenda> agendaMap, Meeting meeting) {
        AIMeetingReport.Response aiResponse = aiMeetingReportClient.getAiMeetingReport(meeting.getId());

        meeting.updateReport(aiResponse.summary(), aiResponse.keyDecisions());

        aiResponse.agendaSummaries()
                .forEach((summary) -> {
                    Long agendaRedisId = summary.agendaKey();
                    Agenda agenda = agendaMap.get(agendaRedisId);
                    agenda.updateSummary(summary.summary());
                });

        aiResponse.actionItems()
                .forEach((actionItem) -> {
                    Long agendaRedisId = actionItem.agendaKey();
                    Agenda agenda = agendaMap.get(agendaRedisId);
                    agenda.updateActionItem(actionItem.actionItem());
                });
    }
}
