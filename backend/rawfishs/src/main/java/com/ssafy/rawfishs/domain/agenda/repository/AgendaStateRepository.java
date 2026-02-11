package com.ssafy.rawfishs.domain.agenda.repository;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Slf4j
@RequiredArgsConstructor
@Repository
public class AgendaStateRepository {
    private final RedisOperator redisOperator;

    /**
     *  안건 순서별 안건 id
     *  자료구조: sortedSet(ZSet)
     *  key = meeting:{meetingId}:agendas
     *           score=1  -> value=agendaId
     *           score=2  -> value=agendaId
     *           score=3  -> value=agendaId
     **/

     /*  각 안건별 안건 정보
     *  자료구조: Hash
     *  key = meeting:{meetingId}:agenda:{agendaId}
     *           agendaId
     *           title
     *           isChecked
     *           sortOrder
     *           estimatedMinutes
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
        return String.format(MEETING_OFF_AGENDA_KEY,meetingId);
    }

    public String getMeetingAgendaScore(Long meetingId, Long agendaId) {
        return String.valueOf(redisOperator.zScore(getMeetingAgendasKey(meetingId), agendaId));
    }

    public AgendasDto.AgendaDto getAgenda(Long meetingId, Long agendaId) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        Map<Object, Object> entry = redisOperator.hEntries(meetingAgendaKey);
        return AgendasDto.AgendaDto.of(
                Long.parseLong(entry.get("id").toString()),
                entry.get("title").toString(),
                Boolean.parseBoolean(entry.get("isChecked").toString()),
                Integer.parseInt(entry.get("sortOrder").toString()),
                Integer.parseInt(entry.get("estimatedMinutes").toString())
        );
    }

    public List<AgendasDto.AgendaDto> getAgendas(Long meetingId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);

        return redisOperator.zRangeWithScores(meetingAgendasKey,0,-1)
                .stream()
                .map(tuple -> {
                    Long agendaId = Long.parseLong(tuple.getValue().toString());
                    String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
                    String name = (String) redisOperator.hGet(meetingAgendaKey, "id");
                    String title = (String) redisOperator.hGet(meetingAgendaKey, "title");
                    boolean isChecked = Boolean.parseBoolean(String.valueOf(redisOperator.hGet(meetingAgendaKey, "isChecked")));
                    int sortOrder = (int)Double.parseDouble(getMeetingAgendaScore(meetingId,agendaId));
                    int estimatedMinutes = Integer.parseInt((String) redisOperator.hGet(meetingAgendaKey, "estimatedMinutes"));

                    return AgendasDto.AgendaDto.of(agendaId,title,isChecked,sortOrder,estimatedMinutes);
                })
                .toList();
    }

    public boolean existsMeetingAgenda(Long meetingId, Long agendaId) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        return redisOperator.containsKey(meetingAgendaKey);
    }

    public Long saveAgendas(Long meetingId, Integer score) {
        Long agendaId = redisOperator.increment(getMeetingAgendaSequenceKey(meetingId)); // 아젠다 id 생성
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        redisOperator.zAdd(meetingAgendasKey, String.valueOf(agendaId), Double.valueOf(score));
        return agendaId;
    }

    public void saveAgenda(Long meetingId, Long agendaId, Map<String,Object> map) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hPutAll(meetingAgendaKey, map);
    }

    public void saveCurrentAgenda(Long meetingId, Map<String,String> agenda) {
        String meetingCurrentAgendaKey = getMeetingCurrentAgendaKey(meetingId);
        redisOperator.sAdd(meetingCurrentAgendaKey, agenda);
    }

    public void updateAgenda(Long meetingId, Long agendaId, String field, Object value) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hSet(meetingAgendaKey, field, String.valueOf(value));
    }

    public void deleteAgendas(Long meetingId, Long agendaId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        redisOperator.zRemove(meetingAgendasKey, String.valueOf(agendaId));
    }

    public void deleteMeetingAgendaSequence(Long meetingId) {
        String meetingAgendaSequenceKey = getMeetingAgendaSequenceKey(meetingId);
        redisOperator.delete(meetingAgendaSequenceKey);
    }

    public void deleteAgendasInBatch(Long meetingId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        redisOperator.delete(meetingAgendasKey);
    }

    public void deleteAgenda(Long meetingId, Long agendaId) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hDeleteAll(meetingAgendaKey);
    }
}
