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
}
