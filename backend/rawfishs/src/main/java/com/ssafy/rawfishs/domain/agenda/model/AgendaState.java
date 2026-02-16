package com.ssafy.rawfishs.domain.agenda.model;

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
                "isChecked", String.valueOf(false)
        );
    }
}
