package com.ssafy.rawfishs.domain.meetingparticipant.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

import java.util.Arrays;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum ParticipantType {
    HOST("HOST"),
    PARTICIPANT("PARTICIPANT");

    private final String value;

    public static ParticipantType from(String value) {
        return Arrays.stream(values())
                .filter(v -> v.name().equalsIgnoreCase(value))
                .findFirst()
                .orElseThrow(() ->
                        new IllegalArgumentException("Invalid ParticipantType: " + value)
                );
    }
}
