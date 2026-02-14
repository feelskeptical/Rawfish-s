package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.model.MeetingSttState;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.stereotype.Repository;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_STT_STREAM_KEY;

@RequiredArgsConstructor
@Repository
public class MeetingSttRepository {
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    public static String getMeetingSttStreamKey(Long meetingId) {
        return String.format(MEETING_STT_STREAM_KEY, meetingId);
    }

    public List<MeetingSttState> getMeetingSttHistory(Long meetingId) {
        String meetingSttStreamKey = getMeetingSttStreamKey(meetingId);

        List<MapRecord<String, String, String>> range = redisOperator.range(meetingSttStreamKey, "-", "+");

        return range.stream()
                .map(entry->
                        jsonConverter.deserialize(entry.getValue(), MeetingSttState.class)
                )
                .toList();
    }

    public void deleteMeetingSttHistory(Long meetingId) {
        String meetingSttStreamKey = getMeetingSttStreamKey(meetingId);
        redisOperator.delete(meetingSttStreamKey);
    }
}
