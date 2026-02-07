package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.infrastructure.redis.stream.listener.SttStreamListener.getSpokenAt;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_STT_STREAM_KEY;

@RequiredArgsConstructor
@Repository
public class MeetingSttRepository {
    private final RedisOperator redisOperator;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    public static String getMeetingSttStreamKey(Long meetingId) {
        return String.format(MEETING_STT_STREAM_KEY, meetingId);
    }

    public List<SttMessagesDto.SttMessageDto> getMeetingSttHistory(Long meetingId) {
        String meetingSttStreamKey = getMeetingSttStreamKey(meetingId);

        List<MapRecord<String, Object, Object>> range = redisOperator.range(meetingSttStreamKey, "-", "+");

        return range.stream()
                .map((entry)->{
                    Map<Object, Object> value = entry.getValue();

                    String userId = (String) value.get("userId");
                    String stt = value.get("stt").toString();
                    long relativeTime = Long.parseLong((String) value.get("relativeTime"));
                    String spokenAt = getSpokenAt(relativeTime);

                    // 위 데이터로부터 필요한 추가 데이터
                    Long parsedUserId = null;
                    if (userId != null && userId.matches("-?\\d+")) {
                        parsedUserId = Long.parseLong(userId);
                    }

                    String nickname = parsedUserId != null? meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, parsedUserId, "nickname") : userId;

                    return SttMessagesDto.SttMessageDto.of(nickname, stt, spokenAt);
                })
                .toList();
    }

    public void deleteMeetingSttHistory(Long meetingId) {
        String meetingSttStreamKey = getMeetingSttStreamKey(meetingId);
        redisOperator.delete(meetingSttStreamKey);
    }
}
