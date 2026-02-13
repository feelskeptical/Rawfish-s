package com.ssafy.rawfishs.domain.agenda.model;

import java.time.LocalDateTime;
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
                "agenda", title,
                "checkedAt", LocalDateTime.now().toString()
        );
    }
}
