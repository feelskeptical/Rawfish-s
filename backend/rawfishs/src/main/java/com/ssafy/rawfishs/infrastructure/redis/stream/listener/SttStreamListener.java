package com.ssafy.rawfishs.infrastructure.redis.stream.listener;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.dto.MeetingSttDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.stream.StreamListener;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.STT_LIVE;

@Slf4j
@RequiredArgsConstructor
@Component
public class SttStreamListener implements StreamListener<String, MapRecord<String, String, String>>  {
    private final StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;
    private final ObjectMapper objectMapper;
    private final SimpMessagingTemplate messagingTemplate;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    @Override
    public void onMessage(MapRecord<String, String, String> message) {
        String streamKey = message.getStream(); // meeting:1:stt
        Long meetingId = extractMeetingIdFrom(streamKey);

        MeetingSttDto meetingSttDto = objectMapper.convertValue(message.getValue(), MeetingSttDto.class);
        String spokenAt = getSpokenAt(Long.parseLong(meetingSttDto.relativeTime()));

        Long parsedUserId = null;
        if (meetingSttDto.userId() != null && meetingSttDto.userId().matches("-?\\d+")) {
            parsedUserId = Long.parseLong(meetingSttDto.userId());
        }

        String name = parsedUserId != null? meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, parsedUserId, "nickname") : meetingSttDto.userId();

        log.info("[STT] meetingId={}, entryId={}, nickname={}, stt={}", meetingId, message.getId(), name, meetingSttDto.stt());

        SttMessagesDto.SttMessageDto payload = SttMessagesDto.SttMessageDto.of(name, meetingSttDto.stt(),spokenAt);
        MeetingDto.Response response = MeetingDto.Response.of(STT_LIVE, payload);
        messagingTemplate.convertAndSend("/topic"+ MEETING_PUBLIC_CHANNEL + meetingId, response);
    }

    private Long extractMeetingIdFrom(String streamKey) {
        String[] split = streamKey.split(":");
        return Long.valueOf(split[1]);
    }

    public static String getSpokenAt(long relativeTime) {
        Duration duration = Duration.ofSeconds(relativeTime);
        long hours = duration.toHours();
        long minutes = duration.toMinutesPart();
        long seconds = duration.toSecondsPart();

        return String.format("%02d:%02d:%02d", hours, minutes, seconds);
    }
}
