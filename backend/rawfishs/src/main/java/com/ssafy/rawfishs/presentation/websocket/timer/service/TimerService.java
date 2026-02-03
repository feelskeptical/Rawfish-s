package com.ssafy.rawfishs.presentation.websocket.timer.service;

import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.timer.dto.TimerDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_TIMER_STATE_KEY;

@Slf4j
@Service
public class TimerService {
    private static final String TIMER_TOPIC_PREFIX = "/topic/timer/";
    private static final long MAX_DURATION_SECONDS = 60L * 60L * 6L;
    private static final Duration TIMER_STATE_TTL = Duration.ofDays(1);

    private final SimpMessageSendingOperations messageTemplate;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(1);
    private final Map<Long, ScheduledFuture<?>> activeTimers = new ConcurrentHashMap<>();
    private final Map<Long, TimerState> activeTimerStates = new ConcurrentHashMap<>();

    public TimerService(SimpMessageSendingOperations messageTemplate,
                        MeetingParticipantStateRepository meetingParticipantStateRepository,
                        RedisOperator redisOperator,
                        JsonConverter jsonConverter) {
        this.messageTemplate = messageTemplate;
        this.meetingParticipantStateRepository = meetingParticipantStateRepository;
        this.redisOperator = redisOperator;
        this.jsonConverter = jsonConverter;
    }

    public void startTimer(Long meetingId, TimerDto.StartRequest request, Long userId) {
        validateMeetingHost(meetingId, userId);
        long durationSeconds = sanitizeDuration(request.durationSeconds());

        LocalDateTime startedAt = LocalDateTime.now();
        LocalDateTime endsAt = startedAt.plusSeconds(durationSeconds);

        cancelTimer(meetingId);

        TimerDto.Message startMessage = TimerDto.Message.of(startedAt, endsAt, durationSeconds);
        MeetingDto.Response startResponse = MeetingDto.Response.of(MeetingEventType.TIMER_START, startMessage);
        messageTemplate.convertAndSend(TIMER_TOPIC_PREFIX + meetingId, startResponse);
        saveTimerState(meetingId, TimerDto.State.of(startedAt, endsAt, durationSeconds, true));

        ScheduledFuture<?> future = scheduler.schedule(() -> {
            TimerDto.Message endMessage = TimerDto.Message.of(startedAt, endsAt, durationSeconds);
            MeetingDto.Response endResponse = MeetingDto.Response.of(MeetingEventType.TIMER_END, endMessage);
            messageTemplate.convertAndSend(TIMER_TOPIC_PREFIX + meetingId, endResponse);
            activeTimerStates.remove(meetingId);
            saveTimerState(meetingId, TimerDto.State.of(startedAt, endsAt, durationSeconds, false));
        }, durationSeconds, TimeUnit.SECONDS);

        activeTimers.put(meetingId, future);
        activeTimerStates.put(meetingId, new TimerState(startedAt, endsAt, durationSeconds));
        log.info("[info] timer started meetingId={}, durationSeconds={}", meetingId, durationSeconds);
    }

    public void stopTimer(Long meetingId, Long userId) {
        validateMeetingHost(meetingId, userId);
        TimerState state = activeTimerStates.remove(meetingId);
        if (state == null) {
            return;
        }

        cancelTimer(meetingId);
        TimerDto.Message stopMessage = TimerDto.Message.of(state.startedAt(), state.endsAt(), state.durationSeconds());
        MeetingDto.Response stopResponse = MeetingDto.Response.of(MeetingEventType.TIMER_STOP, stopMessage);
        messageTemplate.convertAndSend(TIMER_TOPIC_PREFIX + meetingId, stopResponse);
        saveTimerState(meetingId, TimerDto.State.of(state.startedAt(), state.endsAt(), state.durationSeconds(), false));
        log.info("[info] timer stopped meetingId={}, durationSeconds={}", meetingId, state.durationSeconds());
    }

    public void syncTimer(Long meetingId, String username) {
        TimerDto.State state = getTimerState(meetingId);
        if (state == null) {
            return;
        }
        MeetingDto.Response response = MeetingDto.Response.of(MeetingEventType.TIMER_SYNC, state);
        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    private void cancelTimer(Long meetingId) {
        ScheduledFuture<?> previous = activeTimers.remove(meetingId);
        if (previous != null) {
            previous.cancel(false);
        }
    }

    private long sanitizeDuration(long durationSeconds) {
        if (durationSeconds <= 0) {
            return 1;
        }
        return Math.min(durationSeconds, MAX_DURATION_SECONDS);
    }

    private void saveTimerState(Long meetingId, TimerDto.State state) {
        String key = String.format(MEETING_TIMER_STATE_KEY, meetingId);
        String json = jsonConverter.serialize(state);
        redisOperator.set(key, json, TIMER_STATE_TTL);
    }

    private TimerDto.State getTimerState(Long meetingId) {
        String key = String.format(MEETING_TIMER_STATE_KEY, meetingId);
        Object raw = redisOperator.get(key);
        if (raw == null) {
            return null;
        }
        return jsonConverter.deserialize(String.valueOf(raw), TimerDto.State.class);
    }

    private void validateMeetingHost(Long meetingId, Long userId) {
        String participantType = meetingParticipantStateRepository.getMeetingParticipantInfo(meetingId, userId, "participantType");
        if (!ParticipantType.HOST.name().equals(participantType)) {
            throw new WebSocketException(ErrorType.MEETING_HOST_REQUIRED);
        }
    }

    private record TimerState(
            LocalDateTime startedAt,
            LocalDateTime endsAt,
            long durationSeconds
    ) {
    }
}
