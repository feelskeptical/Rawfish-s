package com.ssafy.rawfishs.domain.meetingparticipant.repository;

import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MeetingParticipantRepository extends JpaRepository<MeetingParticipant, Long> {
    @Query("select count(mp) > 0 from MeetingParticipant mp where mp.user.id = :userId and mp.meeting.id = :meetingId")
    boolean existsByUserIdAndMeetingId(@Param("userId") Long userId, @Param("meetingId") Long meetingId);
}
