package com.ssafy.rawfishs.domain.agenda.repository;

import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AgendaJpaRepository extends JpaRepository<Agenda, Long> {
    List<Agenda> findAllByMeeting_IdOrderBySortOrderAsc(Long meetingId);
}
