package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface MeetingParticipantRepository extends JpaRepository<MeetingParticipant, Long> {
    boolean existsByUserIdAndMeetingId(Long userId, Long meetingId);
    Optional<MeetingParticipant> findByMeeting_JoinCodeAndRole(String joinCode, ParticipantType role);
    List<MeetingParticipant> findAllByUserIdAndMeeting_EndedAtIsNotNullOrderByMeeting_CreatedAtDesc(Long userId);
}
