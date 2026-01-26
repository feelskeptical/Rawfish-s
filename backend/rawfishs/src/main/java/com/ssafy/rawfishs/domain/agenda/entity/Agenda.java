package com.ssafy.rawfishs.domain.agenda.entity;


import com.ssafy.rawfishs.domain.common.BaseTimeEntity;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
public class Agenda extends BaseTimeEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    private boolean isChecked;

    private Integer sortOrder;

    private int estimatedMinutes;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "meeting_id", nullable = false)
    private Meeting meeting;

    @Builder
    private Agenda(String title, boolean isChecked, Integer sortOrder, int estimatedMinutes, Meeting meeting) {
        this.title = title;
        this.isChecked = isChecked;
        this.sortOrder = sortOrder;
        this.estimatedMinutes = estimatedMinutes;
        this.meeting = meeting;
    }
}
