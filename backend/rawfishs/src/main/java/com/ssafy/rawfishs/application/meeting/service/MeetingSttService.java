package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingSttRepository;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingSttService {
    private final MeetingSttRepository meetingSttRepository;
    private final SimpMessageSendingOperations messageTemplate;

    public void syncSTT(MeetingDto.Request request, Long meetingId, String name) {
        List<SttMessagesDto.SttMessageDto> meetingSttHistory = meetingSttRepository.getMeetingSttHistory(meetingId);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), meetingSttHistory);

        messageTemplate.convertAndSendToUser(name, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }
}
