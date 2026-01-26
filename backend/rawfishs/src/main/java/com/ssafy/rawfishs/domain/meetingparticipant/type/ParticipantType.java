package com.ssafy.rawfishs.domain.meetingparticipant.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum ParticipantType {
    USER("회원"),
    GUEST("비회원")
    ;

    private final String value;
}
