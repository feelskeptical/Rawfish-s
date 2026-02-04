package com.ssafy.rawfishs.application.meeting.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public class MeetingReportDto {
    public record Response(
            @JsonProperty("summary")
            String summary,
            @JsonProperty("key_decisions")
            String keyDecisions,
            @JsonProperty("action_items")
            List<ActionItem> actionItems
    ) {
    }

    public record ActionItem(
            @JsonProperty("agenda_id")
            Long agendaId,
            @JsonProperty("action_item")
            String actionItem
    ) {
    }
}
