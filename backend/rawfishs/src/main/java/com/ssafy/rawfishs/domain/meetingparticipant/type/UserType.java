package com.ssafy.rawfishs.domain.meetingparticipant.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum UserType {
    USER("USER"),
    GUEST("GUEST");

    private final String value;
}
