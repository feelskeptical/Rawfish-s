package com.ssafy.rawfishs.infrastructure.redis.stream.service;

public interface SubscriptionService {
    void subscribe(Long meetingId);
    void unsubscribe(Long meetingId);
}
