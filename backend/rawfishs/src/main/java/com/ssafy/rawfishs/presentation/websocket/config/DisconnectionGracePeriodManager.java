package com.ssafy.rawfishs.presentation.websocket.config;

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
     *
     * @param userId         사용자 ID
     * @param disconnectTask 실행할 작업 (미팅 종료/퇴장 로직)
     */
    public void scheduleDisconnection(Long userId, Runnable disconnectTask) {
        cancelScheduledDisconnection(userId);  // 이미 예약된 작업이 있다면 취소 (중복 방지)

        ScheduledFuture<?> schedule = scheduler.schedule(
                () -> {
                    disconnectTask.run();
                    scheduledDisconnections.remove(userId);
                },
                GRACE_PERIOD_SECONDS,
                TimeUnit.SECONDS
        );

        scheduledDisconnections.put(userId, schedule);
    }

    /**
     * 재연결 시 예약된 작업을 취소
     *
     * @param userId 사용자 ID
     * @return 취소 성공 여부 (예약된 작업이 있었는지)
     */
    public boolean cancelScheduledDisconnection(Long userId) {
        ScheduledFuture<?> schedule = scheduledDisconnections.remove(userId);

        if (schedule != null && !schedule.isDone()) {
            return schedule.cancel(false);
        }

        return false;
    }
}
