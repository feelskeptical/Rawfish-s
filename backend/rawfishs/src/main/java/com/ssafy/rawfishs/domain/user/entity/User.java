package com.ssafy.rawfishs.domain.user.entity;

import com.ssafy.rawfishs.domain.common.BaseTimeEntity;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
public class User extends BaseTimeEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String username;

    @Column(nullable = false)
    private String password;

    @Column(nullable = false)
    private String name;

    @OneToMany(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<MeetingParticipant> meetingParticipants = new ArrayList<>();

    @Builder
    private User(String username, String password, String name) {
        this.username = username;
        this.password = password;
        this.name = name;
    }
}
