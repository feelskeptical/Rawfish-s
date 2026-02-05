package com.ssafy.rawfishs.presentation.websocket.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.*;


/**
 * WebSocket 연결 종료 시 유예 기간을 관리하는 서비스
 * 사용자가 브라우저를 닫거나 네트워크가 끊겼을 때 즉시 퇴장 처리하지 않고
 * 30초 유예 기간을 두어 재연결 가능하도록 함
 */
@Slf4j
@Component
public class DisconnectionGracePeriodManager {
    private static final int GRACE_PERIOD_SECONDS = 30;
    private static final int THREAD_POOL_SIZE = 10;

    private final ScheduledExecutorService scheduler;
    private final Map<Long, ScheduledFuture<?>> scheduledDisconnections;

    public DisconnectionGracePeriodManager() {
        this.scheduler = Executors.newScheduledThreadPool(THREAD_POOL_SIZE);
        this.scheduledDisconnections = new ConcurrentHashMap<>();
    }

    /**
     * 유예 기간 후 실행될 작업을 예약
     * @param userId 사용자 ID
     * @param disconnectTask 실행할 작업 (미팅 종료/퇴장 로직)
     */
    public void scheduleDisconnection(Long userId, Runnable disconnectTask) {
        // 이미 예약된 작업이 있다면 취소 (중복 방지)
        cancelScheduledDisconnection(userId);

        log.info("[Disconnect Grace Period] 사용자 {} 의 연결 종료 처리를 {}초 후 예약", userId, GRACE_PERIOD_SECONDS);

        ScheduledFuture<?> future = scheduler.schedule(
                () -> {
                    try {
                        log.info("[Disconnect Grace Period] 사용자 {} 의 유예 기간 만료. 연결 종료 처리 시작", userId);
                        disconnectTask.run();
                        scheduledDisconnections.remove(userId);
                        log.info("[Disconnect Grace Period] 사용자 {} 의 연결 종료 처리 완료", userId);
                    } catch (Exception e) {
                        log.error("[Disconnect Grace Period] 사용자 {} 의 연결 종료 처리 중 에러 발생", userId, e);
                        scheduledDisconnections.remove(userId);
                    }
                },
                GRACE_PERIOD_SECONDS,
                TimeUnit.SECONDS
        );

        scheduledDisconnections.put(userId, future);
    }

    /**
     * 재연결 시 예약된 작업을 취소
     * @param userId 사용자 ID
     * @return 취소 성공 여부 (예약된 작업이 있었는지)
     */
    public boolean cancelScheduledDisconnection(Long userId) {
        ScheduledFuture<?> future = scheduledDisconnections.remove(userId);

        if (future != null && !future.isDone()) {
            boolean cancelled = future.cancel(false);
            if (cancelled) {
                log.info("[Disconnect Grace Period] 사용자 {} 재연결 감지. 예약된 연결 종료 처리 취소", userId);
            }
            return cancelled;
        }

        return false;
    }
}
