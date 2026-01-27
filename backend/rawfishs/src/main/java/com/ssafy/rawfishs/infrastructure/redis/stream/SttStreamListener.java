package com.ssafy.rawfishs.infrastructure.redis.stream;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingSttRepository;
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
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.STT_LIVE;

@Slf4j
@RequiredArgsConstructor
@Component
public class SttStreamListener implements StreamListener<String, MapRecord<String, String, String>> {
    private final StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;
    private final SimpMessagingTemplate messagingTemplate;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;
    private final MeetingSttRepository meetingSTTRepository;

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

        // redis stream으로부터 받은 데이터
        String entryId = message.getId().getValue();
        Long userId = Long.parseLong(value.get("userId"));
        String stt = value.get("stt");
        Long timestamp = message.getId().getTimestamp();

        // 위 데이터로부터 필요한 추가 데이터 조회
        Long meetingId = currentMeetingParticipantRepository.getUserCurrentMeetingId(userId);
        String name = currentMeetingParticipantRepository.getMeetingParticipantInfo(meetingId, userId, "name");

        // STT entry index에 저장
        meetingSTTRepository.saveMeetingSttEntry(meetingId, entryId, timestamp);

        // 응답
        LocalTime createdAt = Instant.ofEpochMilli(timestamp)
                .atZone(ZoneId.systemDefault())
                .toLocalTime();

        log.info("[STT] meetingId={}, entryId={}, name={}, stt={}, createdAt={}", meetingId, message.getId(), name, stt, createdAt);
        SttMessagesDto.SttMessageDto payload = SttMessagesDto.SttMessageDto.of(name, stt, createdAt);
        MeetingDto.Response response = MeetingDto.Response.of(STT_LIVE, payload);

        messagingTemplate.convertAndSend("/topic"+ MEETING_PUBLIC_CHANNEL + meetingId, response);
    }
}
