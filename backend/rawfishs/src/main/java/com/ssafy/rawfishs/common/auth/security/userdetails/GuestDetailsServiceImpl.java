package com.ssafy.rawfishs.common.auth.security.userdetails;

import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GuestDetailsServiceImpl implements UserDetailsService {
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;

    @Override
    public UserDetails loadUserByUsername(String userId) throws UsernameNotFoundException {
        // 게스트 정보가 있는지 확인
        if (!currentMeetingParticipantRepository.existsUserCurrentMeetingKey(Long.valueOf(userId))) {
            throw new BusinessException(ErrorType.FAILED_AUTHENTICATION);
        }

        return CustomUserDetails.of(Long.valueOf(userId), userId);
    }
}
