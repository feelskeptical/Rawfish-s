package com.ssafy.rawfishs.infrastructure.redis.config;

import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import org.springframework.context.annotation.Bean;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.PatternTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.data.redis.listener.adapter.MessageListenerAdapter;

public class RedisPubSubConfig {
    public static final String TOPIC_PATTERN ="/meetings/*";

    // redis pub/sub의 특정 토픽을 subscribe
    @Bean
    public RedisMessageListenerContainer redisMessageListenerContainer(
            RedisConnectionFactory redisConnectionFactory, MessageListenerAdapter messageListenerAdapter){
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(redisConnectionFactory);
        container.addMessageListener(messageListenerAdapter, new PatternTopic(TOPIC_PATTERN));
        return container;
    }

    // redis에서 수신된 메시지를 처리하는 객체 생성
    @Bean
    public MessageListenerAdapter messageListenerAdapter(RedisPubSubService redisPubSubService){
        return new MessageListenerAdapter(redisPubSubService, "onMessage"); // RedisPubSubService의 onMessage가 수신된 메시지를 처리하도록 지정
    }
}
