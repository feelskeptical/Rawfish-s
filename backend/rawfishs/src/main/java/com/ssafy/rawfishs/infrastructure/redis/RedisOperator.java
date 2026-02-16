package com.ssafy.rawfishs.infrastructure.redis;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Range;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.StreamOperations;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class RedisOperator {
    private final RedisTemplate<String, String> redisTemplate;

    public void delete(String key) {
        redisTemplate.delete(key);
    }

    public boolean containsKey(String key) {
        return Boolean.TRUE.equals(redisTemplate.hasKey(key));
    }


    // string
    public void set(String key, String value, Duration duration) {
        redisTemplate.opsForValue().set(key, value, duration);
    }

    public void set(String key, String value) {
        redisTemplate.opsForValue().set(key, value);
    }

    public boolean setnx(String key, String value) {
        return redisTemplate.opsForValue().setIfAbsent(key, value);
    }

    public String get(String key) {
        return redisTemplate.opsForValue().get(key);
    }

    public Long increment(String key) {
        return redisTemplate.opsForValue().increment(key);
    }

    public Long incrementBy(String key, long delta) {
        return redisTemplate.opsForValue().increment(key, delta);
    }


    // list
    public void lRightPush(String key, String value) {
        redisTemplate.opsForList().rightPush(key, value);
    }

    public List<String> lRange(String key, long start, long end) {
        return redisTemplate.opsForList().range(key, start, end);
    }

    public void lRemove(String key, Object value) {
        redisTemplate.opsForList().remove(key, 0, value);
    }


    // sorted Set
    public void zAdd(String key, String value, Double score) {
        redisTemplate.opsForZSet().add(key, value, score);
    }

    public boolean zContains(String key, Object value) {
        return redisTemplate.opsForZSet().score(key, value) != null;
    }

    public void zRemove(String key, Object value) {
        redisTemplate.opsForZSet().remove(key, value);
    }

    public Double zScore(String key, Object value) {
        return redisTemplate.opsForZSet().score(key, String.valueOf(value));
    }

    public Set<ZSetOperations.TypedTuple<String>> zRangeWithScores(String key, long start, long end) {
        return redisTemplate.opsForZSet().rangeWithScores(key, start, end);
    }


    // hash
    public Object hGet(String key, String field) {
        return redisTemplate.opsForHash().get(key, field);
    }

    public Map<Object, Object> hEntries(String key) {
        return redisTemplate.opsForHash().entries(key);
    }

    public void hSet(String key, String field, Object value) {
        redisTemplate.opsForHash().put(key, field, value);
    }

    public void hPutAll(String key, Map<String, String> values) {
        redisTemplate.opsForHash().putAll(key, values);
    }

    public void hDeleteAll(String key) {
        redisTemplate.delete(key);
    }


    // stream
    public List<MapRecord<String, String, String>> range(String key, String startId, String endId) {
        StreamOperations<String, String, String> streamOperations = redisTemplate.opsForStream();
        return streamOperations.range(key, Range.closed(startId, endId));
    }

    public void sDelete(MapRecord<String, Object, Object> record) {
        redisTemplate.opsForStream().delete(record);
    }

    public void sAdd(String key, Map<String, String> record) {
        redisTemplate.opsForStream().add(key, record);
    }


    // set
    public void setAdd(String key, String value) {
        redisTemplate.opsForSet().add(key, value);
    }

    public void setRemove(String key, String value) {
        redisTemplate.opsForSet().remove(key, value);
    }
}
