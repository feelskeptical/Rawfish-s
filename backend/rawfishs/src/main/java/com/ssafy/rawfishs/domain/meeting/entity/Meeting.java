package com.ssafy.rawfishs.domain.meeting.entity;

import com.ssafy.rawfishs.domain.common.BaseTimeEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
public class Meeting extends BaseTimeEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    private String description;

    private boolean isActive;

    private String roomUrl;

    private String joinCode;

    private LocalDateTime endedAt;

    @Builder
    private Meeting(String title, String description, boolean isActive, String roomUrl, String joinCode, LocalDateTime endedAt) {
        this.title = title;
        this.description = description;
        this.isActive = isActive;
        this.roomUrl = roomUrl;
        this.joinCode = joinCode;
        this.endedAt = endedAt;
    }
}
