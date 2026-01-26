package com.ssafy.rawfishs.domain.meetingparticipant.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum ParticipantType {
    HOST("HOST"),
    PARTICIPANT("PARTICIPANT");

    private final String value;
}
