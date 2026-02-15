package com.ssafy.rawfishs.infrastructure.redis.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;

import java.time.Duration;

@Slf4j
@Configuration
@RequiredArgsConstructor
public class RedisStreamConfig {

    private final RedisConnectionFactory redisConnectionFactory;

    @Bean(initMethod = "start")
    public StreamMessageListenerContainer<String, MapRecord<String, String, String>> sttStreamContainer() {
        StreamMessageListenerContainer.StreamMessageListenerContainerOptions<String, MapRecord<String, String, String>> options =
                StreamMessageListenerContainer.StreamMessageListenerContainerOptions.builder()
                        .pollTimeout(Duration.ofSeconds(1)) // 데이터 없을 경우 최대 대기 시간 1s
                        .errorHandler((ex) -> log.error("[error] {}", ex.getMessage()))
                        .build();

        return StreamMessageListenerContainer.create(redisConnectionFactory, options);
    }
}