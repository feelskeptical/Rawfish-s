package com.ssafy.rawfishs.presentation.websocket.util;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@RequiredArgsConstructor
@Component
public class JsonConverter {
    private final JsonMapper jsonMapper;

    // Object -> String(JSON)
    public String serialize(Object value) {
        return jsonMapper.writeValueAsString(value);
    }

    // String(JSON) -> Object
    public <T> T deserialize(String json, Class<T> type) {
        return jsonMapper.readValue(json, type);
    }

    // Object (Map, etc.) -> Target Type (JsonConverter를 통한 변환)
    public <T> T convert(Object value, Class<T> type) {
        if (value instanceof String str) {
            return deserialize(str, type);
        }
        return jsonMapper.convertValue(value, type);
    }
}
