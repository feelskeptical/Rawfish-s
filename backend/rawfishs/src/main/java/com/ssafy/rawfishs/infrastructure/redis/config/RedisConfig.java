package com.ssafy.rawfishs.infrastructure.redis.config;

import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import io.lettuce.core.RedisURI;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.connection.RedisPassword;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceClientConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.listener.PatternTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.data.redis.listener.adapter.MessageListenerAdapter;
import org.springframework.data.redis.serializer.StringRedisSerializer;

@RequiredArgsConstructor
@Configuration
public class RedisConfig {
    public static final String TOPIC_PATTERN ="/meetings/*";

    @Value("${spring.data.redis.url}")
    private String url;

    @Value("${spring.data.redis.ssl.enabled}")
    private boolean isSslEnabled;

    // 기본 연결 객체
    @Bean
    public RedisConnectionFactory redisConnectionFactory() {
        RedisURI redisURI = RedisURI.create(url);

        RedisStandaloneConfiguration config =
                new RedisStandaloneConfiguration(
                        redisURI.getHost(),
                        redisURI.getPort()
                );

        if (redisURI.getUsername() != null) {
            config.setUsername(redisURI.getUsername());
        }

        if (redisURI.getPassword() != null) {
            config.setPassword(RedisPassword.of(redisURI.getPassword()));
        }

        LettuceClientConfiguration.LettuceClientConfigurationBuilder builder =
                LettuceClientConfiguration.builder();

        if (isSslEnabled || redisURI.isSsl()) {
            builder.useSsl();
        }

        LettuceClientConfiguration clientConfig = builder.build();

        return new LettuceConnectionFactory(config, clientConfig);
    }

    @Bean
    public RedisTemplate<String, Object> redisTemplate() {
        RedisTemplate<String, Object> redisTemplate = new RedisTemplate<>();

        redisTemplate.setKeySerializer(new StringRedisSerializer());
        redisTemplate.setValueSerializer(new StringRedisSerializer());
        redisTemplate.setHashKeySerializer(new StringRedisSerializer());
        redisTemplate.setHashValueSerializer(new StringRedisSerializer());

        redisTemplate.setConnectionFactory(redisConnectionFactory());

        return redisTemplate;
    }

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
