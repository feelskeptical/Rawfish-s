package com.ssafy.rawfishs.domain.meetingparticipant.entity;

import com.ssafy.rawfishs.domain.common.BaseTimeEntity;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.entity.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;


@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
public class MeetingParticipant extends BaseTimeEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    private ParticipantType role;

    @Column(nullable = false)
    private String nickname;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "meeting_id", nullable = false)
    private Meeting meeting;

    @Builder
    private MeetingParticipant(ParticipantType role, User user, Meeting meeting, String nickname) {
        this.role = role;
        this.user = user;
        this.meeting = meeting;
        this.nickname = nickname;
    }
}
