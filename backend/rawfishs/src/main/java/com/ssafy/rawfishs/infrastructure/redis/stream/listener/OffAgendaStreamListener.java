package com.ssafy.rawfishs.infrastructure.redis.stream.listener;

import com.ssafy.rawfishs.infrastructure.redis.stream.model.OffAgendaState;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.stream.StreamListener;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.OFF_AGENDA;

@Slf4j
@RequiredArgsConstructor
@Component
public class OffAgendaStreamListener implements StreamListener<String, MapRecord<String, String, String>> {
    private final StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;
    private final ObjectMapper objectMapper;
    private final SimpMessagingTemplate messagingTemplate;

    @Override
    public void onMessage(MapRecord<String, String, String> message) {
        String streamKey = message.getStream();
        Long meetingId = extractMeetingIdFrom(streamKey);

        OffAgendaState offAgendaState = objectMapper.convertValue(message.getValue(), OffAgendaState.class);

        log.info("[info] meetingId={}, 안건이탈 감지={}", meetingId, offAgendaState);

        MeetingDto.Response response = MeetingDto.Response.of(OFF_AGENDA, offAgendaState);
        messagingTemplate.convertAndSend("/topic"+ MEETING_PUBLIC_CHANNEL + meetingId, response);
    }

    private Long extractMeetingIdFrom(String streamKey) {
        String[] split = streamKey.split(":");
        return Long.valueOf(split[1]);
    }
}
