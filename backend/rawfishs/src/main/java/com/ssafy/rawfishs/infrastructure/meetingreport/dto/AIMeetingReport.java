package com.ssafy.rawfishs.infrastructure.meetingreport.dto;


import java.util.List;

public class AIMeetingReport {
    public record Response(
            String summary,
            String keyDecisions,
            List<AIMeetingReport.AgendaSummary> agendaSummaries,
            List<AIMeetingReport.ActionItem> actionItems
    ) {
    }

    public record AgendaSummary(
            Long agendaKey,
            String agendaTitle,
            String summary
    ) {
    }

    public record ActionItem(
            Long agendaKey,
            String actionItem
    ) {
    }
}
