package com.ssafy.rawfishs.application.meeting.util;


import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;

@RequiredArgsConstructor
@Component
public class MeetingJoinCodeGenerator {
    private static final String JOIN_CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    private static final int JOIN_CODE_LENGTH = 8;
    private static final SecureRandom random = new SecureRandom();
    private final MeetingStateRepository meetingStateRepository;

    public String generateUniqueJoinCode(Long meetingId) {
        while (true) {
            String joinCode = generateJoinCode();

            boolean isReserved = meetingStateRepository.tryReserveJoinCode(meetingId, joinCode);

            if (isReserved) {
                return joinCode;
            }
        }
    }

    private String generateJoinCode() {
        StringBuilder stringBuilder = new StringBuilder(JOIN_CODE_LENGTH);

        for (int i = 0; i < JOIN_CODE_LENGTH; i++) {
            int index = random.nextInt(JOIN_CODE_CHARS.length());
            stringBuilder.append(JOIN_CODE_CHARS.charAt(index));
        }

        return stringBuilder.toString();
    }
}
