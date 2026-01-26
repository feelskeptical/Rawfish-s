package com.ssafy.rawfishs.common.auth.security.userdetails;

import com.ssafy.rawfishs.domain.user.entity.User;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;

@RequiredArgsConstructor
public class CustomUserDetails implements UserDetails {
    @Getter
    private final Long userId;
    private final String username;

    public static CustomUserDetails from(User user) {
        return new CustomUserDetails(user.getId(), user.getUsername());
    }

    public static CustomUserDetails of(Long userId, String username) {
        return new CustomUserDetails(userId, username);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return null;
    }

    @Override
    public String getPassword() {
        return null;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return true;
    }
}
