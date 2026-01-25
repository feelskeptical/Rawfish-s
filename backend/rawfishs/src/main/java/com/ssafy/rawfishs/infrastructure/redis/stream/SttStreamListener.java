package com.ssafy.rawfishs.infrastructure.redis.stream;

import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.stream.StreamListener;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Map;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.STT;

@Slf4j
@RequiredArgsConstructor
@Component
public class SttStreamListener implements StreamListener<String, MapRecord<String, String, String>> {
    private final StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;
    private final SimpMessagingTemplate messagingTemplate;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;

    @PostConstruct
    public void start() {
        container.receive(
                StreamOffset.latest(MEETING_STT_STREAM_KEY),
                this
        );
        container.start();
    }

    @Override
    public void onMessage(MapRecord<String, String, String> message) {
        Map<String, String> value = message.getValue();
        /**
         * XADD meeting:stt * userId 2 stt "안녕하세요"
         *
         * K: meeting:stt
         * entry_Id: 1769321862125-0
         * V:
         *    userId: 2
         *    stt: 안녕하세요
         *
         */
        Long userId = Long.parseLong(value.get("userId"));
        String stt = value.get("stt");
        LocalTime createdAt = Instant.ofEpochMilli(message.getId().getTimestamp())
                .atZone(ZoneId.systemDefault())
                .toLocalTime();

        Long meetingId = currentMeetingParticipantRepository.getUserCurrentMeetingId(userId);
        String name = currentMeetingParticipantRepository.getMeetingParticipantInfo(meetingId, userId, "name");

        log.info("[STT] meetingId={}, entryId={}, name={}, stt={}, createdAt={}", meetingId, message.getId(), name, stt, createdAt);
        SttStreamMessageDto payload = new SttStreamMessageDto(name, stt, createdAt);
        MeetingDto.Response response = MeetingDto.Response.of(STT, payload);

        messagingTemplate.convertAndSend("/topic"+ MEETING_CHANNEL + meetingId, response);
    }
}
