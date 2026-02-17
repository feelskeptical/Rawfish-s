package com.ssafy.rawfishs.presentation.websocket.meeting.controller;

import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingEventType;
import com.ssafy.rawfishs.presentation.websocket.meeting.handler.MeetingEventHandler;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
public class MeetingEventDispatcher {
    private final Map<MeetingEventType, MeetingEventHandler> handlerMap;

    public MeetingEventDispatcher(List<MeetingEventHandler> handlerList) {
        this.handlerMap = handlerList.stream()
                .collect(Collectors.toMap(MeetingEventHandler::getEventType, handler -> handler));
    }

    public void dispatch(MeetingDto.Request request, Long meetingId, Principal principal) {
        MeetingEventHandler meetingEventHandler = handlerMap.get(request.eventType());

        if (meetingEventHandler == null) {
            throw new WebSocketException(ErrorType.INVALID_MEETING_EVENT_TYPE);
        }

        meetingEventHandler.handle(request, meetingId, principal);
    }
}
