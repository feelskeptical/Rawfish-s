package com.ssafy.rawfishs.presentation.websocket.util;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class RedisOperator {
    private final RedisTemplate<String, Object> redisTemplate;
    private final JsonConverter jsonConverter;

    public void set(String key, Object value, Duration duration) {
        redisTemplate.opsForValue().set(key, value, duration);
    }

    public void set(String key, Object value) {
        redisTemplate.opsForValue().set(key, value);
    }

    public Object get(String key) {
        return redisTemplate.opsForValue().get(key);
    }

    public void delete(String key) {
        redisTemplate.delete(key);
    }

    public boolean containsKey(String key) {
        return Boolean.TRUE.equals(redisTemplate.hasKey(key));
    }

    public void zAdd(String key, String value, Double score) {
        redisTemplate.opsForZSet().add(key, value, score);
    }

    public boolean zContains(String key, Object value) {
        return redisTemplate.opsForZSet().score(key, value) != null;
    }

    public void zRemove(String key, Object value) {
        redisTemplate.opsForZSet().remove(key, value);
    }

    public Set<ZSetOperations.TypedTuple<Object>> zRangeWithScores(String key) {
        return redisTemplate.opsForZSet().rangeWithScores(key, 0, -1);
    }

    public Object hGet(String key, String field) {
        return redisTemplate.opsForHash().get(key, field);
    }

    public void hSet(String key, String field, Object value) {
        redisTemplate.opsForHash().put(key, field, value);
    }

    public Double zScore(String key, Object value) {
        return redisTemplate.opsForZSet().score(key, String.valueOf(value));
    }

    public Long increment(String key) {
        return redisTemplate.opsForValue().increment(key);
    }

    public void hPutAll(String key, Map<String, Object> values) {
        redisTemplate.opsForHash().putAll(key, values);
    }

    public void zDelete(String key, Object value) {
        redisTemplate.opsForZSet().remove(key, value);
    }

    public void hDeleteAll(String key) {
        redisTemplate.delete(key);
    }

}
