package com.ssafy.rawfishs.presentation.websocket.meeting.handler.queue;

import com.ssafy.rawfishs.application.meeting.service.MeetingQueueService;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.common.auth.util.SecurityUtil;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType.QUEUE_REMOVE;

@RequiredArgsConstructor
@Component
public class QueueRemoveHandler implements MeetingEventHandler {
    private final MeetingQueueService meetingQueueService;

    @Override
    public MeetingEventType getEventType() {
        return QUEUE_REMOVE;
    }

    @Override
    public void handle(MeetingDto.Request request, Long meetingId, Principal principal) {
        meetingQueueService.removeQueue(request, meetingId, SecurityUtil.extractUserId(principal));
    }
}
