package com.ssafy.rawfishs.presentation.websocket.config;

import com.ssafy.rawfishs.common.auth.jwt.JwtTokenAuthenticator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;


import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.messaging.simp.stomp.StompCommand.*;

@Slf4j
@RequiredArgsConstructor
@Component
public class JwtAuthenticationInterceptor implements ChannelInterceptor {
    private final JwtTokenAuthenticator jwtTokenAuthenticator;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor != null && CONNECT.equals(accessor.getCommand())) {
            String authHeader = accessor.getFirstNativeHeader(AUTHORIZATION);
            Authentication authentication = jwtTokenAuthenticator.attemptAuthentication(authHeader);
            accessor.setUser(authentication);
        }

        return message;
    }
}
