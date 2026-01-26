package com.ssafy.rawfishs.presentation.websocket.config;

import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;


@Slf4j
@Component
public class WebSocketEventListener {

    @EventListener
    public void connectHandle(SessionConnectEvent event) {
        handleEvent(event.getMessage(), "연결");
    }

    @EventListener
    public void disconnectHandle(SessionDisconnectEvent event) {
        handleEvent(event.getMessage(), "연결 해제");
    }

    private void handleEvent(Message<?> message, String action) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(message);

        String sessionId = accessor.getSessionId();
        Authentication authentication = (Authentication) accessor.getUser();

        if (authentication.getPrincipal() instanceof CustomUserDetails customUserDetails) {
            log.info("[info] userId={}, sessionId={} {}", customUserDetails.getUserId(), sessionId, action);
        }
    }
}
