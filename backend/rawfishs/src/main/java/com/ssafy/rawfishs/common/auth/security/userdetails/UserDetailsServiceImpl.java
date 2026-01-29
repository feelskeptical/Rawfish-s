package com.ssafy.rawfishs.common.auth.security.userdetails;

import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class UserDetailsServiceImpl implements UserDetailsService {
    private final UserRepository userRepository;

    @Override
    public UserDetails loadUserByUsername(String userId) throws UsernameNotFoundException {
        return userRepository.findById(Long.parseLong(userId))
                .map((user)-> CustomUserDetails.of(user.getId(), user.getUsername()))
                .orElseThrow(()-> new BusinessException(ErrorType.USER_NOT_FOUND));
    }
}
