package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.util.MeetingJoinCodeGenerator;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.converter.JsonConverter;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.livekit.LiveKitTokenGenerator;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.OffAgendaSubscriptionService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.SttSubscriptionService;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.HOST;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;


@Service
@RequiredArgsConstructor
public class MeetingService {
    private final SttSubscriptionService sttSubscriptionService;
    private final OffAgendaSubscriptionService offAgendaSubscriptionService;
    private final MeetingParticipantService meetingParticipantService;
    private final MeetingRepository meetingRepository;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final UserRepository userRepository;
    private final MeetingStateRepository meetingStateRepository;
    private final LiveKitTokenGenerator liveKitTokenGenerator;
    private final MeetingJoinCodeGenerator meetingJoinCodeGenerator;
    private final RedisPubSubService pubSubService;
    private final MeetingEndService meetingEndService;
    private final JsonConverter jsonConverter;

    @Transactional
    public MeetingCreateDto.Response createMeeting(MeetingCreateDto.Request request, Long userId) {
        // 미팅 엔티티 생성하여 db에 저장
        Meeting meeting = meetingRepository.save(request.toEntity());
        meetingStateRepository.saveActiveMeeting(meeting.getId()); // redis의 활성화된 미팅 목록에 저장

        // 회의 참여 코드 생성
        String joinCode = meetingJoinCodeGenerator.generateUniqueJoinCode(meeting.getId());
        meeting.updateJoinCode(joinCode);

        // 호스트 정보 redis에 저장
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

        MeetingParticipantState host = MeetingParticipantState.createHost(user.getId(), request.nickname());
        meetingParticipantService.saveMeetingParticipant(meeting.getId(), user.getId(), host);

        // livekit 토큰 생성
        String livekitToken = liveKitTokenGenerator.generateToken(meeting.getId().toString(), request.nickname());

        // redis stream 구독
        sttSubscriptionService.subscribe(meeting.getId());
        offAgendaSubscriptionService.subscribe(meeting.getId());

        return MeetingCreateDto.Response.of(meeting, user.getId(), request.nickname(), livekitToken);
    }

    public void endMeeting(Long meetingId, MeetingDto.Request request, Long userId) {
        validateMeetingHost(meetingId, userId);

        // 즉시 응답 전송
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), null);
        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));

        // 나머지 작업은 비동기로 처리
        meetingEndService.processEndMeetingAsync(meetingId);
    }

    private void validateMeetingHost(Long meetingId, Long userId) {
        MeetingParticipantState meetingParticipant = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, userId)
                .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

        if (HOST != meetingParticipant.participantType()) {
            throw new WebSocketException(ErrorType.MEETING_HOST_REQUIRED);
        }
    }
}
