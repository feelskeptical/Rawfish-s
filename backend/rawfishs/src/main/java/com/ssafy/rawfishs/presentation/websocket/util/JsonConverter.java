package com.ssafy.rawfishs.presentation.websocket.util;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@RequiredArgsConstructor
@Component
public class JsonConverter {
    private final ObjectMapper objectMapper;

    // Object -> String(JSON)
    public String serialize(Object value) {
        return objectMapper.writeValueAsString(value);
    }

    // String(JSON) -> Object
    public <T> T deserialize(String json, Class<T> type) {
        return objectMapper.readValue(json, type);
    }

    // Object (Map, etc.) -> Target Type (JsonConverter를 통한 변환)
    public <T> T deserialize(Object value, Class<T> type) {
        if (value instanceof String str) {
            return deserialize(str, type);
        }
        return objectMapper.convertValue(value, type);
    }
}
