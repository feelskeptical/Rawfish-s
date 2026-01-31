package com.ssafy.rawfishs.infrastructure.redis.stream;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.NonNull;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.stream.StreamListener;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.STT_LIVE;

@Slf4j
@RequiredArgsConstructor
@Component
public class SttStreamListener implements StreamListener<String, MapRecord<String, String, String>> {
    private final StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;
    private final SimpMessagingTemplate messagingTemplate;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    @PostConstruct
    public void start() {
        container.start(); // 구독은 회의 생성 시 동적으로 추가
    }

    @Override
    public void onMessage(MapRecord<String, String, String> message) {
        Map<String, String> value = message.getValue();

        String streamKey = message.getStream(); // meeting:1:stt
        String[] split = streamKey.split(":");
        Long meetingId = Long.valueOf(split[1]);

        // redis stream으로부터 받은 데이터
        Long userId = Long.parseLong(value.get("userId"));
        String stt = value.get("stt");
        long relativeTime = Long.parseLong(value.get("relativeTime"));
        String spokenAt = getSpokenAt(relativeTime);

        // 위 데이터로부터 필요한 추가 데이터 조회
        String name = meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, userId, "nickname");

        // 응답 구성
        log.info("[STT] meetingId={}, entryId={}, nickname={}, stt={}", meetingId, message.getId(), name, stt);
        SttMessagesDto.SttMessageDto payload = SttMessagesDto.SttMessageDto.of(name, stt,spokenAt);
        MeetingDto.Response response = MeetingDto.Response.of(STT_LIVE, payload);

        messagingTemplate.convertAndSend("/topic"+ MEETING_PUBLIC_CHANNEL + meetingId, response);
    }

    public static String getSpokenAt(long relativeTime) {
        Duration duration = Duration.ofSeconds(relativeTime);
        long hours = duration.toHours();
        long minutes = duration.toMinutesPart();
        long seconds = duration.toSecondsPart();

        return String.format("%02d:%02d:%02d", hours, minutes, seconds);
    }
}
