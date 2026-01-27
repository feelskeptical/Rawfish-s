package com.ssafy.rawfishs.domain.meeting.repository;

import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeetingRepository extends JpaRepository<Meeting, Long> {
    boolean existsByJoinCode(String joinCode);
}
