package com.ssafy.rawfishs.presentation.websocket.util;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Range;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class RedisOperator {
    private final RedisTemplate<String, Object> redisTemplate;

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

    public Long increment(String key) {
        return redisTemplate.opsForValue().increment(key);
    }

    public Long incrementBy(String key, long delta) {
        return redisTemplate.opsForValue().increment(key, delta);
    }


    public void lRightPush(String key, String value) {
        redisTemplate.opsForList().rightPush(key, value);
    }

    public List<Object> lRange(String key, long start, long end) {
        return redisTemplate.opsForList().range(key, start, end);
    }

    public void remove(String key, Object value) {
        redisTemplate.opsForList().remove(key, 0, value);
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

    public Double zScore(String key, Object value) {
        return redisTemplate.opsForZSet().score(key, String.valueOf(value));
    }

    public Set<ZSetOperations.TypedTuple<Object>> zRangeWithScores(String key) {
        return redisTemplate.opsForZSet().rangeWithScores(key, 0, -1);
    }

    public Set<Object> zRange(String key) {
        return redisTemplate.opsForZSet().range(key, 0, -1);
    }

    public Object hGet(String key, String field) {
        return redisTemplate.opsForHash().get(key, field);
    }

    public Map<Object, Object> hEntries(String key) {
        return redisTemplate.opsForHash().entries(key);
    }

    public void hSet(String key, String field, Object value) {
        redisTemplate.opsForHash().put(key, field, value);
    }

    public void hPutAll(String key, Map<String, Object> values) {
        redisTemplate.opsForHash().putAll(key, values);
    }

    public void hDeleteAll(String key) {
        redisTemplate.delete(key);
    }


    public List<MapRecord<String, Object, Object>> range(String streamKey, String startId, String endId) {
        return redisTemplate.opsForStream()
                .range(streamKey, Range.closed(startId, endId));
    }

    public void sDelete(MapRecord<String,Object,Object> record) {
        redisTemplate.opsForStream().delete(record);
    }

    public void sAdd(String streamKey, Map<String, String> record) {
        redisTemplate.opsForStream().add(streamKey, record);
    }


    public void setAdd(String streamKey, String value) {
        redisTemplate.opsForSet().add(streamKey, value);
    }

    public void setRemove(String streamKey, String value) {
        redisTemplate.opsForSet().remove(streamKey, value);
    }
}
