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

    // Redis에서 사용하던 agendaId(회의 내 로컬 id)
    private Integer redisAgendaId;

    private String actionItem;

    private String summary;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "meeting_id", nullable = false)
    private Meeting meeting;

    @Builder
    private Agenda(String title, boolean isChecked, Integer sortOrder, int estimatedMinutes, Integer redisAgendaId,
                   String actionItem, String summary, Meeting meeting) {
        this.title = title;
        this.isChecked = isChecked;
        this.sortOrder = sortOrder;
        this.estimatedMinutes = estimatedMinutes;
        this.redisAgendaId = redisAgendaId;
        this.actionItem = actionItem;
        this.summary = summary;
        this.meeting = meeting;
    }

    public void updateActionItem(String actionItem) {
        this.actionItem = actionItem;
    }

    public void updateSummary(String summary) {
        this.summary = summary;
    }
}
