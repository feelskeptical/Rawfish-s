package com.ssafy.rawfishs.presentation.websocket;

import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

@Slf4j
@RequiredArgsConstructor
@Controller
public class TestController {

    private final RedisPubSubService pubSubService;

    @MessageMapping("/test")
    public void test(String message){
        log.info("[info] message={}",message);
        pubSubService.publish("/test",message);
    }
}
