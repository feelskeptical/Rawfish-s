package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingSttRepository;
import com.ssafy.rawfishs.infrastructure.redis.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingSttService {
    private final MeetingSttRepository meetingSttRepository;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;

    public void syncSTT(MeetingDto.Request request, Long meetingId) {
        List<SttMessagesDto.SttMessageDto> meetingSttHistory = meetingSttRepository.getMeetingSttHistory(meetingId);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), meetingSttHistory);

        pubSubService.publish(MEETING_CHANNEL + meetingId, jsonConverter.serialize(response));

    }
}
