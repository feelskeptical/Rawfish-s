package com.ssafy.rawfishs.domain.agenda.repository;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@RequiredArgsConstructor
@Repository
public class AgendaRepository {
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
        return String.format(MEETING_AGENDAS_REDIS_KEY, meetingId);
    }

    public static String getMeetingAgendaKey(Long meetingId, Long agendaId) {
        return String.format(MEETING_AGENDA_REDIS_KEY, meetingId, agendaId);
    }

    public Double getMeetingAgendaScore(Long meetingId) {
        return redisOperator.zScore(MEETING_AGENDAS_REDIS_KEY, meetingId);
    }

    public List<AgendasDto.AgendaDto> getAgendas(Long meetingId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);

        return redisOperator.zRangeWithScores(meetingAgendasKey)
                .stream()
                .map(tuple -> {
                    Long agendaId = Long.parseLong(tuple.getValue().toString());
                    String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
                    String name = (String) redisOperator.hGet(meetingAgendaKey, "id");
                    String title = (String) redisOperator.hGet(meetingAgendaKey, "title");
                    boolean isChecked = (boolean) redisOperator.hGet(meetingAgendaKey, "isChecked");
                    int sortOrder = getMeetingAgendaScore(meetingId).intValue();
                    int estimatedMinutes = (int) redisOperator.hGet(meetingAgendaKey, "estimatedMinutes");

                    return AgendasDto.AgendaDto.of(agendaId,title,isChecked,sortOrder,estimatedMinutes);
                })
                .toList();
    }

    public Long saveAgendas(Long meetingId, Integer score) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        Long agendaId= redisOperator.increment(meetingAgendasKey);
        redisOperator.zAdd(meetingAgendasKey, String.valueOf(agendaId), Double.valueOf(score));
        return agendaId;
    }

    public void saveAgenda(Long meetingId, Long agendaId, Map<String,Object> map) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hPutAll(meetingAgendaKey, map);
    }

    public void updateAgenda(Long meetingId, Long agendaId, String field, Object value) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hSet(meetingAgendaKey, field, value);
    }

    public Long deleteAgendas(Long meetingId) {
        String meetingAgendasKey = getMeetingAgendasKey(meetingId);
        Long agendaId= redisOperator.increment(meetingAgendasKey);
        redisOperator.zDelete(meetingAgendasKey, String.valueOf(agendaId));
        return agendaId;
    }

    public void deleteAgenda(Long meetingId, Long agendaId) {
        String meetingAgendaKey = getMeetingAgendaKey(meetingId, agendaId);
        redisOperator.hDeleteAll(meetingAgendaKey);
    }
}
