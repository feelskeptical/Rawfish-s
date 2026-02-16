package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingHistoryDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingReportDto;
import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.application.meeting.util.MeetingJoinCodeGenerator;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.livekit.LiveKitTokenGenerator;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.OffAgendaSubscriptionService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.SttSubscriptionService;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import com.ssafy.rawfishs.infrastructure.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.HOST;

@Service
@RequiredArgsConstructor
public class MeetingService {
    private final MeetingRepository meetingRepository;
    private final UserRepository userRepository;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final AgendaRepository agendaRepository;
    private final SttSubscriptionService sttSubscriptionService;
    private final OffAgendaSubscriptionService offAgendaSubscriptionService;
    private final MeetingStateRepository meetingStateRepository;
    private final FileStorageClient fileStorageClient;
    private final ObjectMapper objectMapper;

    private final MeetingJoinCodeGenerator meetingJoinCodeGenerator;
    private final LiveKitTokenGenerator liveKitTokenGenerator;

    @Transactional
    public MeetingCreateDto.Response createMeeting(MeetingCreateDto.Request request, Long userId) {
        // 미팅 엔티티 생성하여 db에 저장
        Meeting meeting = request.toEntity();
        meetingRepository.save(meeting);
        meetingStateRepository.saveActiveMeeting(meeting.getId()); // redis의 활성화된 미팅 목록에 저장

        // 회의 참여 코드 생성
        String joinCode = meetingJoinCodeGenerator.generateUniqueJoinCode(meeting.getId());
        meeting.updateJoinCode(joinCode);

        // 호스트 정보 redis에 저장
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

        MeetingParticipantState host = MeetingParticipantState.createHost(user.getId(), request.nickname());
        saveMeetingParticipant(meeting.getId(), user.getId(), host);

        // livekit 토큰 생성
        String livekitToken = liveKitTokenGenerator.generateToken(meeting.getId().toString(), request.nickname());

        // redis stream 구독
        sttSubscriptionService.subscribe(meeting.getId());
        offAgendaSubscriptionService.subscribe(meeting.getId());

        return MeetingCreateDto.Response.of(meeting, user.getId(), request.nickname(), livekitToken);
    }

    public MeetingJoinDto.JoinInfoResponse getMeetingJoinInfo(String joinCode) {
        Meeting meeting = getActiveMeetingByJoinCode(joinCode);

        String hostNickname = meetingParticipantStateRepository.findAll(meeting.getId()).stream()
                .filter(participant -> HOST.equals(participant.participantType()))
                .map(MeetingParticipantState::nickname)
                .findFirst()
                .orElse(null);

        return MeetingJoinDto.JoinInfoResponse.of(hostNickname, meeting);
    }

    @Transactional
    public MeetingJoinDto.JoinResponse joinMeeting(String joinCode, MeetingJoinDto.Request request, Long userId, boolean isGuest) {
        Meeting meeting = getActiveMeetingByJoinCode(joinCode);

        Long joinUserId = isGuest ? generateGuestUserId(meeting.getId()): userId;

        MeetingParticipantState participant = isGuest ?
                MeetingParticipantState.createGuestParticipant(joinUserId, request.nickname())
                : MeetingParticipantState.createUserParticipant(joinUserId, request.nickname());

        saveMeetingParticipant(meeting.getId(), joinUserId, participant);

        String livekitToken = liveKitTokenGenerator.generateToken(meeting.getId().toString(), request.nickname());

        return MeetingJoinDto.JoinResponse.of(meeting, joinUserId, livekitToken);
    }

    @Transactional(readOnly = true)
    public List<MeetingHistoryDto.Item> getMeetingHistory(Long userId) {
        List<MeetingParticipant> participants =
                meetingParticipantRepository.findAllByUserIdAndMeeting_EndedAtIsNotNullOrderByMeeting_CreatedAtDesc(userId);

        return participants.stream()
                .map(MeetingHistoryDto.Item::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public MeetingReportDto.Response getMeetingReportFromDb(Long meetingId) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        List<Agenda> agendas = agendaRepository.findAll(meetingId);
        return buildReportResponse(meeting, agendas);
    }


    private MeetingReportDto.Response buildReportResponse(Meeting meeting, List<Agenda> agendas) {
        Long meetingDurationMinutes = calculateMeetingDurationMinutes(meeting);
        List<MeetingReportDto.ActionItemDetail> items = agendas.stream()
                .map(agenda -> new MeetingReportDto.ActionItemDetail(
                        agenda.getId(),
                        agenda.getTitle(),
                        agenda.getSortOrder(),
                        agenda.getEstimatedMinutes(),
                        agenda.getActionItem(),
                        agenda.getSummary()
                ))
                .toList();
        List<SttMessagesDto.SttMessageDto> scripts = loadScripts(meeting.getScriptUrl());

        return new MeetingReportDto.Response(
                meeting.getTitle(),
                meeting.getDescription(),
                meeting.getSummary(),
                meeting.getKeyDecisions(),
                meetingDurationMinutes,
                meeting.getParticipantCount(),
                items,
                scripts
        );
    }

    private List<SttMessagesDto.SttMessageDto> loadScripts(String scriptUrl) {
        if (scriptUrl == null || scriptUrl.isBlank()) {
            return List.of();
        }

        byte[] bytes = fileStorageClient.download(scriptUrl);
        if (bytes == null || bytes.length == 0) {
            return List.of();
        }

        SttMessagesDto.SttMessageDto[] scripts = objectMapper.readValue(bytes, SttMessagesDto.SttMessageDto[].class);
        if (scripts == null || scripts.length == 0) {
            return List.of();
        }
        return Arrays.asList(scripts);
    }

    private void saveMeetingParticipant(Long meetingId, Long userId, MeetingParticipantState meetingParticipantState) {
        meetingParticipantStateRepository.saveMeetingParticipants(meetingId, userId);
        meetingParticipantStateRepository.saveUserCurrentMeeting(userId, meetingId);
        meetingParticipantStateRepository.saveMeetingUser(meetingId, userId, meetingParticipantState);
        meetingParticipantStateRepository.saveMeetingParticipantCount(meetingId, userId);
    }

    @Transactional(readOnly = true)
    private Meeting getActiveMeetingByJoinCode(String joinCode) {
        Long meetingId = meetingStateRepository.findByJoinCode(joinCode);

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        if (!meeting.isActive() || meeting.getEndedAt() != null) {
            throw new BusinessException(ErrorType.MEETING_NOT_ACTIVE);
        }

        return meeting;
    }

    private Long generateGuestUserId(Long meetingId) {
        long guestId;

        do {
            guestId = UUID.randomUUID().getMostSignificantBits() & Long.MAX_VALUE;
        } while (meetingParticipantStateRepository.existsMeetingUser(guestId, meetingId));

        return guestId;
    }

    private Long calculateMeetingDurationMinutes(Meeting meeting) {
        LocalDateTime start = meeting.getCreatedAt();
        LocalDateTime end = meeting.getEndedAt();
        if (start == null || end == null) {
            return null;
        }
        return Duration.between(start, end).toMinutes();
    }
}
