package com.ssafy.rawfishs.infrastructure.redis.stream.listener;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.dto.MeetingSttDto;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.stream.StreamListener;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;
import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.STT_LIVE;

@Slf4j
@RequiredArgsConstructor
@Component
public class SttStreamListener implements StreamListener<String, MapRecord<String, String, String>> {
    private final StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;
    private final JsonConverter jsonConverter;
    private final SimpMessagingTemplate messagingTemplate;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    @Override
    public void onMessage(MapRecord<String, String, String> message) {
        String streamKey = message.getStream(); // meeting:1:stt
        Long meetingId = extractMeetingIdFrom(streamKey);

        MeetingSttDto meetingSttDto = jsonConverter.deserialize(message.getValue(), MeetingSttDto.class);
        log.info("[info] meetingId={}, STT={}", meetingId, meetingSttDto);

        String spokenAt = getSpokenAt(Long.parseLong(meetingSttDto.relativeTime()));
        String nickname = getSpeakerNickname(meetingSttDto, meetingId);

        SttMessagesDto.SttMessageDto payload = SttMessagesDto.SttMessageDto.of(nickname, meetingSttDto.stt(), spokenAt);
        MeetingDto.Response response = MeetingDto.Response.of(STT_LIVE, payload);
        messagingTemplate.convertAndSend("/topic" + MEETING_PUBLIC_CHANNEL + meetingId, response);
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

    private String getSpeakerNickname(MeetingSttDto meetingSttDto, Long meetingId) {
        String nickname = meetingSttDto.userId();

        if (meetingSttDto.userId() != null && meetingSttDto.userId().matches("^-?\\d+$")) {
            Long userId = Long.parseLong(meetingSttDto.userId());

            MeetingParticipantState meetingParticipantState = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, userId)
                    .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

            nickname = meetingParticipantState.nickname();
        }

        return nickname;
    }
}
