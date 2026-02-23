package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.user.entity.User;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

public class TestFixture {
    public static Meeting createTestMeeting() {
        return Meeting.builder()
                .title("테스트 미팅")
                .description("테스트 미팅입니다.")
                .isActive(true)
                .build();
    }

    public static User createTestUser(String name) {
        return User.builder()
                .username("test" + UUID.randomUUID())
                .password("password")
                .name(name)
                .build();
    }

    public static List<User> createTestUsers(int count) {
        return IntStream.range(0, count)
                .mapToObj(i -> createTestUser("테스트 유저" + i))
                .toList();
    }
}
