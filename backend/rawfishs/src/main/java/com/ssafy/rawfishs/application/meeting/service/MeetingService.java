package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingHistoryDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingInfoDto;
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
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.type.UserType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.livekit.LiveKitTokenGenerator;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.OffAgendaSubscriptionService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.SttSubscriptionService;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import com.ssafy.rawfishs.infrastructure.redis.RedisOperator;
import io.livekit.server.AccessToken;
import io.livekit.server.RoomJoin;
import io.livekit.server.RoomName;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class MeetingService {
    private final MeetingRepository meetingRepository;
    private final UserRepository userRepository;
    private final RedisOperator redisOperator;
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

    @Transactional(readOnly = true)
    public MeetingJoinDto.Response getMeetingJoinInfo(String joinCode) {
        Meeting meeting = getActiveMeetingByJoinCode(joinCode);
        Long meetingId = meeting.getId();

        String hostNickname = findHostNicknameFromCache(meetingId);

        return new MeetingJoinDto.Response(
                hostNickname,
                meeting.getDescription(),
                meeting.getTitle()
        );
    }

    @Transactional
    public MeetingJoinDto.JoinResponse joinMeeting(String joinCode, MeetingJoinDto.Request request, Long userId, boolean isGuest) {
        Meeting meeting = getActiveMeetingByJoinCode(joinCode);
        Long meetingId = meeting.getId();

        Long joinUserId = userId;
        if (isGuest) {
            joinUserId = generateGuestUserId();
        } else {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));
            joinUserId = user.getId();
        }
        saveParticipantCacheForJoin(meetingId, joinUserId, request.nickname(), isGuest);

        String token = createToken(String.valueOf(meetingId), request.nickname());

        LocalTime meetingStartTime = toLocalTimeOrNull(meeting.getCreatedAt());
        LocalTime serverNow = LocalTime.now();

        return new MeetingJoinDto.JoinResponse(
                meetingId,
                joinUserId,
                token,
                ParticipantType.PARTICIPANT,
                meetingStartTime,
                serverNow
        );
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
        long nullAgendaSummaryCount = agendas.stream()
                .filter(agenda -> agenda.getSummary() == null || agenda.getSummary().isBlank())
                .count();
        log.info("[리포트 조회] meetingId={}, agendas={}, agendaSummaryNullCount={}",
                meeting.getId(),
                agendas.size(),
                nullAgendaSummaryCount
        );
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

    private String createToken(String roomName, String participantName) {
        AccessToken token = new AccessToken(liveKitApiKey, liveKitApiSecret);
        token.setName(participantName);
        token.setIdentity(participantName);
        token.addGrants(new RoomJoin(true), new RoomName(roomName));
        return token.toJwt();
    }

    private Meeting getActiveMeetingByJoinCode(String joinCode) {
        String joinCodeKey = String.format(MEETING_JOIN_CODE_KEY, joinCode);
        Object meetingIdValue = redisOperator.get(joinCodeKey);
        if (meetingIdValue == null) {
            throw new BusinessException(ErrorType.MEETING_NOT_FOUND);
        }
        Long meetingId = Long.valueOf(meetingIdValue.toString());

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        if (!meeting.isActive() || meeting.getEndedAt() != null) {
            throw new BusinessException(ErrorType.MEETING_NOT_ACTIVE);
        }
        return meeting;
    }


    private void saveHostParticipantCache(Long meetingId, User user, String nickname) {
        saveParticipantCache(meetingId, user.getId(), nickname, UserType.USER, ParticipantType.HOST);
    }

    private String findHostNicknameFromCache(Long meetingId) {
        List<MeetingInfoDto.ParticipantInfo> participants =
                meetingParticipantStateRepository.getMeetingParticipants(meetingId);
        if (participants == null || participants.isEmpty()) {
            return null;
        }

        for (MeetingInfoDto.ParticipantInfo participant : participants) {
            if (ParticipantType.HOST.equals(participant.participantType())) {
                return participant.nickname();
            }
        }
        return null;
    }

    public void saveParticipantCacheForJoin(Long meetingId, Long userId, String nickname, boolean isGuest) {
        UserType userType = isGuest ? UserType.GUEST : UserType.USER;
        saveParticipantCache(meetingId, userId, nickname, userType, ParticipantType.PARTICIPANT);
    }

    private void saveMeetingParticipant(Long meetingId, Long userId, MeetingParticipantState meetingParticipantState) {
        meetingParticipantStateRepository.saveMeetingParticipants(meetingId, userId);
        meetingParticipantStateRepository.saveUserCurrentMeeting(userId, meetingId);
        meetingParticipantStateRepository.saveMeetingUser(meetingId, userId, meetingParticipantState);
        meetingParticipantStateRepository.saveMeetingParticipantCount(meetingId, userId);
    }

    private Long generateGuestUserId() {
        long userId;
        do {
            userId = -Math.abs(random.nextLong());
            if (userId == 0) {
                userId = -1;
            }
        } while (redisOperator.containsKey(String.format(USER_CURRENT_MEETING_KEY, userId)));
        return userId;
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
