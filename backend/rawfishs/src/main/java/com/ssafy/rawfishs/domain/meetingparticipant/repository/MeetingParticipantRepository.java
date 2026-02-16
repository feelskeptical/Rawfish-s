package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MeetingParticipantRepository extends JpaRepository<MeetingParticipant, Long> {
    boolean existsByUserIdAndMeetingId(Long userId, Long meetingId);
    List<MeetingParticipant> findAllByUserId(Long userId);
}
