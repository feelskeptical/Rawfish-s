package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingInfoDto;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.CurrentMeetingParticipantRepository;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;

@RequiredArgsConstructor
@Service
public class MeetingInfoService {
    private final MeetingRepository meetingRepository;
    private final CurrentMeetingParticipantRepository currentMeetingParticipantRepository;
    private final AgendaRepository agendaRepository;
    private final SimpMessageSendingOperations messageTemplate;

    public void syncMeetingInfo(Long meetingId, MeetingDto.Request request, String username) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));
        List<MeetingInfoDto.ParticipantInfo> meetingParticipants = currentMeetingParticipantRepository.getMeetingParticipants(meetingId);
        List<AgendasDto.AgendaDto> agendas = agendaRepository.getAgendas(meetingId);

        MeetingInfoDto.Response responsePayload = MeetingInfoDto.Response.from(meeting, meetingParticipants, agendas);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);
        
        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }
}
