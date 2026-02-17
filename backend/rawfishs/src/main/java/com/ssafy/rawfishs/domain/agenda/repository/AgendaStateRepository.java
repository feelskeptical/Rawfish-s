package com.ssafy.rawfishs.domain.agenda.repository;

import com.ssafy.rawfishs.domain.agenda.model.AgendaState;
import com.ssafy.rawfishs.common.response.converter.JsonConverter;
import com.ssafy.rawfishs.infrastructure.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Slf4j
@RequiredArgsConstructor
@Repository
public class AgendaStateRepository {
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    /**
     * 안건 id 생성용(String)
     * key = meeting:{meetingId}:agendas-seq
     *
     *
     * 특정 회의의 안건 (sortedSet)
     * key = meeting:{meetingId}:agendas
     * score = sortOrder
     * value = agendaId
     *
     *
     * 특정 회의의 특정 안건 정보 (Hash)
     * key = meeting:{meetingId}:agenda:{agendaId}
     * field = id
     * field = title
     * field = isChecked
     * field = sortOrder
     * field = estimatedMinutes
     *
     **/

    private static String getMeetingAgendasKey(Long meetingId) {
        return String.format(MEETING_AGENDAS_KEY, meetingId);
    }

    public static String getMeetingAgendaKey(Long meetingId, Long agendaId) {
        return String.format(MEETING_AGENDA_KEY, meetingId, agendaId);
    }

    public static String getMeetingAgendaSequenceKey(Long meetingId) {
        return String.format(MEETING_AGENDAS_SEQUENCE_KEY, meetingId);
    }

    public static String getMeetingCurrentAgendaKey(Long meetingId) {
        return String.format(MEETING_CURRENT_AGENDA_KEY, meetingId);
    }

    public static String getMeetingOffAgendaKey(Long meetingId) {
        return String.format(MEETING_OFF_AGENDA_KEY, meetingId);
    }

    public Optional<AgendaState> findByMeetingIdAndAgendaId(Long meetingId, Long agendaId) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);

        return Optional.ofNullable(redisOperator.hEntries(meetingAgendaKey))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.deserialize(map, AgendaState.class));
    }

    public List<AgendaState> findAll(Long meetingId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);

        Set<ZSetOperations.TypedTuple<String>> tuples = redisOperator.zRangeWithScores(meetingAgendasKey, 0, -1);

        if (tuples == null || tuples.isEmpty()) {
            return List.of();
        }

        return tuples.stream()
                .map(tuple ->
                        findByMeetingIdAndAgendaId(meetingId, Long.parseLong(tuple.getValue()))
                )
                .flatMap(Optional::stream)
                .toList();
    }

    // 아젠다 id를 얻고, 아젠다 목록에 id를 등록
    public Long saveAgendas(Long meetingId, int sortOrder) {
        // 아젠다 id 생성
        String meetingAgendaSequenceKey = getMeetingAgendaSequenceKey(meetingId);
        Long agendaId = redisOperator.increment(meetingAgendaSequenceKey);

        // 아젠다 목록에 id 등록
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        redisOperator.zAdd(meetingAgendasKey, String.valueOf(agendaId), (double) sortOrder);

        return agendaId;
    }

    public void saveAgenda(Long meetingId, Long agendaId, AgendaState agenda) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hPutAll(meetingAgendaKey, agenda.toMap());
    }

    public void saveCurrentAgenda(Long meetingId, Map<String, String> agenda) {
        String meetingCurrentAgendaKey = getMeetingCurrentAgendaKey(meetingId);
        redisOperator.sAdd(meetingCurrentAgendaKey, agenda);
    }

    public void updateAgenda(Long meetingId, Long agendaId, String title, int estimatedMinutes) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hSet(meetingAgendaKey, "title", title);
        redisOperator.hSet(meetingAgendaKey, "estimatedMinutes", String.valueOf(estimatedMinutes));
    }

    public void updateAgendaCheck(Long meetingId, Long agendaId, boolean isChecked) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hSet(meetingAgendaKey, "isChecked", isChecked);
    }

    public void deleteMeetingAgendaSequence(Long meetingId) {
        String meetingAgendaSequenceKey = getMeetingAgendaSequenceKey(meetingId);
        redisOperator.delete(meetingAgendaSequenceKey);
    }

    public void deleteAgendas(Long meetingId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        redisOperator.delete(meetingAgendasKey);
    }

    public void deleteAgendas(Long meetingId, Long agendaId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        redisOperator.zRemove(meetingAgendasKey, agendaId.toString());
    }

    public void deleteAgenda(Long meetingId, Long agendaId) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hDeleteAll(meetingAgendaKey);
    }

    public void deleteCurrentAgenda(Long meetingId) {
        String meetingCurrentAgendaKey = getMeetingCurrentAgendaKey(meetingId);
        redisOperator.delete(meetingCurrentAgendaKey);
    }

    public void deleteOffAgenda(Long meetingId) {
        String meetingCurrentAgendaKey = getMeetingOffAgendaKey(meetingId);
        redisOperator.delete(meetingCurrentAgendaKey);
    }
}
