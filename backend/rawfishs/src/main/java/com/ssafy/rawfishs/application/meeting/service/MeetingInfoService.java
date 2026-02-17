package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.agenda.dto.AgendaDto;
import com.ssafy.rawfishs.application.agenda.dto.AgendasDto;
import com.ssafy.rawfishs.application.agenda.service.AgendaService;
import com.ssafy.rawfishs.application.meeting.dto.*;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingInfoService {
    private final MeetingParticipantService meetingParticipantService;
    private final AgendaService agendaService;
    private final MeetingSttService meetingSttService;
    private final UserRepository userRepository;
    private final MeetingRepository meetingRepository;
    private final SimpMessageSendingOperations messageTemplate;

    @Transactional(readOnly = true)
    public void syncMeetingInfo(Long meetingId, MeetingDto.Request request, String username) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        // 회의 참여자 목록
        List<MeetingParticipantsDto.ParticipantInfo> meetingParticipants = meetingParticipantService.getAllMeetingParticipants(meetingId);

        // 아젠다 목록
        List<AgendasDto.AgendaDto> agendas = agendaService.getAllAgendas(meetingId);

        // 안건 시작 시간, 예상 종료 시간
        MeetingInfoDto.AgendaSchedule schedule = agendaService.calculateAgendaSchedule(meeting);

        MeetingInfoDto.Response responsePayload = MeetingInfoDto.Response.from(meeting, meetingParticipants, agendas, schedule);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), responsePayload);

        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    @Transactional(readOnly = true)
    public List<MeetingHistoryDto.Response> getMeetingHistory(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

        return user.getMeetingParticipants().stream()
                .map(MeetingHistoryDto.Response::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public MeetingReportDto.Response getMeetingReport(Long meetingId) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        List<AgendaDto.Response> agendaDto = meeting.getAgendas().stream()
                .map(AgendaDto.Response::from)
                .toList();

        List<SttMessagesDto.SttMessageDto> scripts = meetingSttService.getMeetingScripts(meeting);

        return MeetingReportDto.Response.of(meeting, agendaDto, scripts);
    }
}
