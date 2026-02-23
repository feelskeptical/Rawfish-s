package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.TestLogUtil;
import com.ssafy.rawfishs.config.IntegrationTest;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;


@IntegrationTest
class MeetingParticipantServiceTest {
    @Autowired
    private MeetingParticipantService meetingParticipantService;

    @Autowired
    private MeetingParticipantRepository meetingParticipantRepository;

    @Autowired
    private MeetingParticipantStateRepository meetingParticipantStateRepository;

    @Autowired
    private MeetingRepository meetingRepository;

    @Autowired
    private UserRepository userRepository;

    private Meeting meeting;

    private List<User> users;

    @BeforeEach
    void setUp() {
        TestLogUtil.startSetUp();

        meeting = meetingRepository.save(TestFixture.createTestMeeting());

        users = userRepository.saveAll(TestFixture.createTestUsers(100));

        users.forEach(user -> {
            MeetingParticipantState participant = MeetingParticipantState.createUserParticipant(user.getId(), user.getName());
            meetingParticipantStateRepository.saveMeetingUser(meeting.getId(),user.getId(),participant);
            meetingParticipantStateRepository.saveMeetingParticipants(meeting.getId(),user.getId());
        });

        TestLogUtil.endSetUp();
    }

    @AfterEach
    void cleanup() {
        TestLogUtil.startCleanup();

        meetingParticipantRepository.deleteAllInBatch();

        users.forEach(user -> {
            meetingParticipantStateRepository.deleteMeetingUser(meeting.getId(),user.getId());
            meetingParticipantStateRepository.deleteMeetingParticipants(meeting.getId(),user.getId());
        });
        userRepository.deleteAllInBatch();

        meetingRepository.deleteAllInBatch();

        TestLogUtil.endCleanup();
    }

    @DisplayName("회의 참여자들을 저장한다.")
    @Test
    void saveMeetingParticipants() {
        TestLogUtil.startTest();
        // when
        meetingParticipantService.saveMeetingParticipants(meeting);

        // then
        assertThat(meetingParticipantRepository.count()).isEqualTo(100);
        TestLogUtil.endTest();
    }

    @DisplayName("JdbcTemplate의 batchUpdate 메서드를 통해 회의 참여자 리스트를 bulk insert 한다.")
    @Test
    void saveMeetingParticipantsBulkInsert2() {
        TestLogUtil.startTest();
        // when
        meetingParticipantService.saveMeetingParticipantsImproved(meeting);

        // then
        assertThat(meetingParticipantRepository.count()).isEqualTo(100);
        TestLogUtil.endTest();
    }
}