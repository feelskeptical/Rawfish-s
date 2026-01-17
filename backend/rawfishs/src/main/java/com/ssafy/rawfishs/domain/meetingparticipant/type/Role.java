package com.ssafy.rawfishs.domain.meetingparticipant.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum Role {
    HOST("방장"),
    PARTICIPANT("참여자")
    ;

    private final String value;
}
