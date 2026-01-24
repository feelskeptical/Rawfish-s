package com.ssafy.rawfishs.infrastructure.redis.service;

import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

@Slf4j
@RequiredArgsConstructor
@Service
public class RedisPubSubService implements MessageListener {
    private final RedisTemplate redisTemplate;
    private final SimpMessageSendingOperations messageTemplate;
    private final JsonConverter jsonConverter;

    public void publish(String channel, Object payload){ // 서버 -> redis
        redisTemplate.convertAndSend(channel, payload);
    }

    @Override
    public void onMessage(Message message, byte[] pattern) { // 서버 -> 클라이언트
        String payload = new String(message.getBody());
        String channel = new String(message.getChannel());

        log.info("[info] channel={}, payload={}", channel, payload);
        messageTemplate.convertAndSend("/topic"+channel, payload);
    }
}
