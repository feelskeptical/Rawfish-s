package com.ssafy.rawfishs.presentation.websocket.util;

import com.ssafy.rawfishs.common.auth.security.userdetails.CustomUserDetails;
import org.springframework.security.core.Authentication;

import java.security.Principal;

public class SecurityUtil {
    public static Long extractUserId(Principal principal) {
        Authentication authentication = (Authentication)principal;
        CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
        return userDetails.getUserId();
    }
}
