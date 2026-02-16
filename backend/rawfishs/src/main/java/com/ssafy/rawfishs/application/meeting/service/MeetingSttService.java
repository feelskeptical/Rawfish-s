package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.common.response.converter.JsonConverter;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingSttRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.model.MeetingSttState;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Arrays;
import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;

@Slf4j
@RequiredArgsConstructor
@Service
public class MeetingSttService {
    private final MeetingSttRepository meetingSttRepository;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final SimpMessageSendingOperations messageTemplate;
    private final FileStorageClient fileStorageClient;
    private final JsonConverter jsonConverter;

    public void syncSTT(MeetingDto.Request request, Long meetingId, String name) {
        List<MeetingSttState> meetingSttStates = meetingSttRepository.getMeetingSttHistory(meetingId);

        List<SttMessagesDto.SttMessageDto> sttMessageDtos = meetingSttStates.stream()
                .map((meetingSttState) -> {
                    String spokenAt = getSpokenAt(Long.parseLong(meetingSttState.relativeTime()));
                    String nickname = getSpeakerNickname(meetingSttState.userId(), meetingId);

                    return SttMessagesDto.SttMessageDto.of(nickname, meetingSttState.stt(), spokenAt);
                })
                .toList();

        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), sttMessageDtos);

        messageTemplate.convertAndSendToUser(name, "/queue" + MEETING_PRIVATE_CHANNEL, response);
    }

    public List<SttMessagesDto.SttMessageDto> getMeetingScripts(Meeting meeting) {
        byte[] scriptsBytes = fileStorageClient.download(meeting.getScriptUrl());
        return Arrays.asList(jsonConverter.deserialize(scriptsBytes, SttMessagesDto.SttMessageDto[].class));
    }

    private String getSpokenAt(long relativeTime) {
        Duration duration = Duration.ofSeconds(relativeTime);
        long hours = duration.toHours();
        long minutes = duration.toMinutesPart();
        long seconds = duration.toSecondsPart();

        return String.format("%02d:%02d:%02d", hours, minutes, seconds);
    }

    private String getSpeakerNickname(String sttUserId, Long meetingId) {
        String nickname = sttUserId;

        if (sttUserId != null && sttUserId.matches("^-?\\d+$")) {
            Long userId = Long.parseLong(sttUserId);

            MeetingParticipantState meetingParticipantState = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, userId)
                    .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

            nickname = meetingParticipantState.nickname();
        }

        return nickname;
    }
}
