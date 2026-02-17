package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.application.meeting.dto.TimerDto;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.common.response.converter.JsonConverter;
import com.ssafy.rawfishs.infrastructure.redis.RedisOperator;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_TIMER_STATE_KEY;

@Slf4j
@Service
public class MeetingTimerService {
    private static final long MAX_DURATION_SECONDS = 60L * 60L * 6L;
    private static final Duration TIMER_STATE_TTL = Duration.ofDays(1);
    private static final ZoneId KST_ZONE = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter KST_FORMATTER = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private final SimpMessageSendingOperations messageTemplate;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final RedisOperator redisOperator;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(1);
    private final Map<Long, ScheduledFuture<?>> activeTimers = new ConcurrentHashMap<>();
    private final Map<Long, TimerState> activeTimerStates = new ConcurrentHashMap<>();

    public MeetingTimerService(SimpMessageSendingOperations messageTemplate,
                               MeetingParticipantStateRepository meetingParticipantStateRepository,
                               RedisOperator redisOperator,
                               RedisPubSubService pubSubService,
                               JsonConverter jsonConverter) {
        this.messageTemplate = messageTemplate;
        this.meetingParticipantStateRepository = meetingParticipantStateRepository;
        this.redisOperator = redisOperator;
        this.pubSubService = pubSubService;
        this.jsonConverter = jsonConverter;
    }

    public void startTimer(MeetingDto.Request request, Long meetingId, Long userId) {
        validateMeetingHost(meetingId, userId);
        TimerDto.StartRequest payload = jsonConverter.deserialize(request.payload(), TimerDto.StartRequest.class);
        long durationSeconds = sanitizeDuration(payload.durationSeconds());

        ZonedDateTime nowKst = ZonedDateTime.now(KST_ZONE);
        String serverNow = nowKst.format(KST_FORMATTER);
        String serverStartAt = serverNow;
        LocalDateTime startedAt = nowKst.toLocalDateTime();
        LocalDateTime endsAt = startedAt.plusSeconds(durationSeconds);

        cancelTimer(meetingId);

        TimerDto.SyncPayload startPayload = TimerDto.SyncPayload.of(durationSeconds, serverNow, serverStartAt, true);
        MeetingDto.Response startResponse = MeetingDto.Response.of(request.eventType(), startPayload);
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(startResponse));
        saveTimerState(meetingId, TimerDto.State.of(startedAt, endsAt, durationSeconds, true));

        ScheduledFuture<?> future = scheduler.schedule(() -> {
            String endNow = ZonedDateTime.now(KST_ZONE).format(KST_FORMATTER);
            String endStartAt = toKstIsoString(startedAt);
            TimerDto.SyncPayload endPayload = TimerDto.SyncPayload.of(durationSeconds, endNow, endStartAt, false);
            MeetingDto.Response endResponse = MeetingDto.Response.of(MeetingEventType.TIMER_END, endPayload);
            pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(endResponse));
            activeTimerStates.remove(meetingId);
            deleteTimerState(meetingId);
        }, durationSeconds, TimeUnit.SECONDS);

        activeTimers.put(meetingId, future);
        activeTimerStates.put(meetingId, new TimerState(startedAt, endsAt, durationSeconds));
        log.info("[info] timer started meetingId={}, durationSeconds={}", meetingId, durationSeconds);
    }

    public void stopTimer(MeetingDto.Request request, Long meetingId, Long userId) {
        validateMeetingHost(meetingId, userId);
        TimerState state = activeTimerStates.remove(meetingId);
        String stopNow = ZonedDateTime.now(KST_ZONE).format(KST_FORMATTER);
        String stopStartAt = state == null ? stopNow : toKstIsoString(state.startedAt());
        long durationSeconds = state == null ? 0 : state.durationSeconds();
        TimerDto.SyncPayload stopPayload = TimerDto.SyncPayload.of(durationSeconds, stopNow, stopStartAt, false);
        MeetingDto.Response stopResponse = MeetingDto.Response.of(request.eventType(), stopPayload);
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(stopResponse));

        if (state == null) {
            log.info("[info] timer stop received after end meetingId={}", meetingId);
            return;
        }

        cancelTimer(meetingId);
        deleteTimerState(meetingId);
        log.info("[info] timer stopped meetingId={}, durationSeconds={}", meetingId, state.durationSeconds());
    }

    public void syncTimer(MeetingDto.Request request, Long meetingId, String username) {
        TimerDto.State state = getTimerStateOrNull(meetingId);
        if (state == null) {
            return;
        }
        String serverNow = ZonedDateTime.now(KST_ZONE).format(KST_FORMATTER);
        String serverStartAt = toKstIsoString(state.startedAt());
        TimerDto.SyncPayload payload = TimerDto.SyncPayload.of(state.durationSeconds(), serverNow, serverStartAt, state.active());
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);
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
            throw new WebSocketException(ErrorType.ARGUMENT_VALID_FAILED);
        }
        return Math.min(durationSeconds, MAX_DURATION_SECONDS);
    }

    private void saveTimerState(Long meetingId, TimerDto.State state) {
        String key = String.format(MEETING_TIMER_STATE_KEY, meetingId);
        String json = jsonConverter.serialize(state);
        redisOperator.set(key, json, TIMER_STATE_TTL);
    }

    private TimerDto.State getTimerStateOrNull(Long meetingId) {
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

    private void deleteTimerState(Long meetingId) {
        String key = String.format(MEETING_TIMER_STATE_KEY, meetingId);
        redisOperator.delete(key);
    }

    private String toKstIsoString(LocalDateTime dateTime) {
        return dateTime.atZone(KST_ZONE).format(KST_FORMATTER);
    }

    private record TimerState(
            LocalDateTime startedAt,
            LocalDateTime endsAt,
            long durationSeconds
    ) {
    }
}
