package com.ssafy.rawfishs.application.user.service;

import com.ssafy.rawfishs.application.user.dto.CheckUsernameDuplicateDto;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@RequiredArgsConstructor
@Service
public class UserService {
    private final UserRepository userRepository;

    @Transactional(readOnly=true)
    public CheckUsernameDuplicateDto.Response checkDuplicateUsername(String username){
        boolean isDuplicate = userRepository.existsByUsername(username);
        return CheckUsernameDuplicateDto.Response.of(isDuplicate);
    }
}
