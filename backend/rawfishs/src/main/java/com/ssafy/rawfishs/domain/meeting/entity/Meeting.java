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

    private String joinCode;

    private String scriptUrl;

    private String summary;

    private String keyDecisions;

    private LocalDateTime endedAt;

    private int participantCount;

    @Builder
    private Meeting(String title, String description, boolean isActive, String joinCode, String summary, String keyDecisions,
                    LocalDateTime endedAt, int participantCount) {
        this.title = title;
        this.description = description;
        this.isActive = isActive;
        this.joinCode = joinCode;
        this.summary = summary;
        this.keyDecisions = keyDecisions;
        this.endedAt = endedAt;
        this.participantCount = participantCount;
    }

    public void endMeeting(String scriptUrl, boolean isActive, LocalDateTime endedAt, int participantCount) {
        this.scriptUrl = scriptUrl;
        this.isActive = isActive;
        this.endedAt = endedAt;
        this.participantCount = participantCount;
    }

    public void updateReport(String summary, String keyDecisions) {
        this.summary = summary;
        this.keyDecisions = keyDecisions;
    }

    public void updateJoinCode(String joinCode) {
        this.joinCode = joinCode;
    }
}
