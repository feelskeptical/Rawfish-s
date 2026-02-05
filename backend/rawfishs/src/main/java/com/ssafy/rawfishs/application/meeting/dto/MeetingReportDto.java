package com.ssafy.rawfishs.application.meeting.dto;

import java.util.List;

public class MeetingReportDto {
    public record Response(
            String meetingTitle,
            String meetingDescription,
            String summary,
            String keyDecisions,
            Long meetingDurationMinutes,
            int participantCount,
            List<ActionItemDetail> actionItems,
            List<SttMessagesDto.SttMessageDto> scripts
    ) {
    }

    public record ActionItemDetail(
            Long agendaId,
            String title,
            Integer sortOrder,
            int estimatedMinutes,
            String actionItem
    ) {
    }

    public record AiResponse(
            String summary,
            String keyDecisions,
            List<AiActionItem> actionItems
    ) {
    }

    public record AiActionItem(
            Long agendaId,
            String actionItem
    ) {
    }
}
