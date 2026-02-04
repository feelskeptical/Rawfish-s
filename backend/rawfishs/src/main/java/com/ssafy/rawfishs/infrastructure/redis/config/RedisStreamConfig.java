package com.ssafy.rawfishs.infrastructure.redis.config;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;

import java.time.Duration;

@Configuration
@RequiredArgsConstructor
public class RedisStreamConfig {

    private final RedisConnectionFactory redisConnectionFactory;

    @Bean(initMethod = "start")
    public StreamMessageListenerContainer<String, MapRecord<String, String, String>> sttStreamContainer() {
        StreamMessageListenerContainer.StreamMessageListenerContainerOptions<String, MapRecord<String, String, String>> options =
                StreamMessageListenerContainer.StreamMessageListenerContainerOptions.builder()
                        .pollTimeout(Duration.ofMillis(10000)) // redis에 새 메시지가 없을 때 최대 100ms까지 block하고 기다림
                        .build();

        return StreamMessageListenerContainer.create(redisConnectionFactory, options);
    }
}