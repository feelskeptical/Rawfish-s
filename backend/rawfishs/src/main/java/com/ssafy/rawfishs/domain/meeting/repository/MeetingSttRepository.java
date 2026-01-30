package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_STT_ENTRY_INDEX_KEY;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_STT_STREAM_KEY;

@RequiredArgsConstructor
@Repository
public class MeetingSttRepository {
    private final RedisOperator redisOperator;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;

    /**
     * 특정 회의의 STT의 entry에 대한 인덱스
     * ZSET
     * <p>
     * meeting:1:stt:index
     * timestamp(score) -> entryId(value)
     */

    public static String getMeetingSttEntryIndexKey(Long meetingId) {
        return String.format(MEETING_STT_ENTRY_INDEX_KEY, meetingId);
    }

    public static String getMeetingSttStreamKey(Long meetingId) {
        return String.format(MEETING_STT_STREAM_KEY, meetingId);
    }
    // entry_id를 index에 저장
    public void saveMeetingSttEntry(Long meetingId, String entryId, Long timestamp) {
        String meetingSttEntryIndex = getMeetingSttEntryIndexKey(meetingId);
        redisOperator.zAdd(meetingSttEntryIndex, entryId, Double.valueOf(timestamp));
    }

    public List<SttMessagesDto.SttMessageDto> getMeetingSttHistory(Long meetingId) {
        // 특정 미팅의 entryId 모두 조회
        Set<Object> entryIds = redisOperator.zRange(getMeetingSttEntryIndexKey(meetingId));

        if (entryIds == null || entryIds.isEmpty()) {
            return List.of();
        }

        String startId = entryIds.iterator().next().toString();
        String endId = entryIds.stream().reduce((a, b) -> b).get().toString();

        // startId와 endId 사이의 stream 엔트리 모두 조회(다른 회의 데이터 섞여있음)
        List<MapRecord<String, Object, Object>> records = redisOperator.range(MEETING_STT_STREAM_KEY, startId, endId);

        // 인덱스로 필터링
        Set<Object> entryIdSet = new HashSet<>(entryIds);

        List<MapRecord<String, Object, Object>> filtered =
                records.stream()
                        .filter(r -> entryIdSet.contains(r.getId().getValue()))
                        .toList();

        // dto로 변환
        return filtered.stream().map((message) -> {
            Map<Object, Object> value = message.getValue();
            // redis stream으로부터 받은 데이터
            Long userId = Long.parseLong((String) value.get("userId"));
            String stt = value.get("stt").toString();
            Long timestamp = message.getId().getTimestamp();

            // 위 데이터로부터 필요한 추가 데이터
            String name = meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, userId, "name");
            LocalTime createdAt = Instant.ofEpochMilli(timestamp)
                    .atZone(ZoneId.systemDefault())
                    .toLocalTime();

            return SttMessagesDto.SttMessageDto.of(name, stt, createdAt);

        }).toList();
    }

    public void deleteMeetingSttHistory(Long meetingId) {
        Set<Object> entryIds = redisOperator.zRange(getMeetingSttEntryIndexKey(meetingId));

        String startId = entryIds.iterator().next().toString();
        String endId = entryIds.stream().reduce((a, b) -> b).get().toString();

        List<MapRecord<String, Object, Object>> records = redisOperator.range(MEETING_STT_STREAM_KEY, startId, endId);

        Set<Object> entryIdSet = new HashSet<>(entryIds);

        // 각 레코드 삭제
        records.stream()
                .filter(record -> entryIdSet.contains(record.getId().getValue()))
                .forEach((filteredRecord) -> {
                    redisOperator.sDelete(filteredRecord);
                    String meetingSttEntryIndexKey = getMeetingSttEntryIndexKey(meetingId);
                    redisOperator.zRemove(meetingSttEntryIndexKey, filteredRecord.getId().getValue());
                });
    }
}
