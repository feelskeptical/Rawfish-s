package com.ssafy.rawfishs.infrastructure.redis.stream.service;

import com.ssafy.rawfishs.domain.agenda.repository.AgendaStateRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.listener.OffAgendaStreamListener;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.data.redis.stream.Subscription;
import org.springframework.stereotype.Service;

import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@RequiredArgsConstructor
@Service
public class OffAgendaSubscriptionService implements SubscriptionService{
    private final StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;
    private final OffAgendaStreamListener offAgendaStreamListener;
    private final ConcurrentHashMap<Long, Subscription> activeSubscriptions = new ConcurrentHashMap<>();

    public void subscribe(Long meetingId) {
        if (activeSubscriptions.containsKey(meetingId)) {
            log.error("[error] meetingId={}, 이미 안건 이탈 redis stream을 구독한 회의입니다.", meetingId);
            return;
        }

        String offAgendaKey = AgendaStateRepository.getMeetingOffAgendaKey(meetingId);

        Subscription subscription = container.receive(
                StreamOffset.latest(offAgendaKey),
                offAgendaStreamListener
        );

        activeSubscriptions.put(meetingId, subscription);
        log.info("[info] meetingId={} 안건 이탈 redis stream 구독 시작", meetingId);
    }

    public void unsubscribe(Long meetingId) {
        Subscription subscription = activeSubscriptions.remove(meetingId);

        if (subscription != null) {
            subscription.cancel();
            log.info("[info] meetingId={} 안건 이탈 redis stream 구독 해제", meetingId);
        }
    }
}
