package com.ssafy.rawfishs.domain.agenda.model;

import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;

import java.util.Map;

public record AgendaState(
    Long id,
    String title,
    int sortOrder,
    boolean isChecked,
    int estimatedMinutes
) {
    public Map<String, String> toMap() {
        return Map.of(
                "id", id.toString(),
                "title", title,
                "sortOrder", String.valueOf(sortOrder),
                "estimatedMinutes", String.valueOf(estimatedMinutes),
                "isChecked", String.valueOf(isChecked)
        );
    }

    public Agenda toEntity(Meeting meeting) {
        return Agenda.builder()
                .title(title)
                .isChecked(isChecked)
                .sortOrder(sortOrder)
                .estimatedMinutes(estimatedMinutes)
                .meeting(meeting)
                .build();
    }
}