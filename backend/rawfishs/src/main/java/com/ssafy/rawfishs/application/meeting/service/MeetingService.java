package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingCreateDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingHistoryDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingInfoDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingReportDto;
import com.ssafy.rawfishs.application.meeting.dto.SttMessagesDto;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.agenda.entity.Agenda;
import com.ssafy.rawfishs.domain.agenda.repository.AgendaRepository;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType;
import com.ssafy.rawfishs.domain.user.type.UserType;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.OffAgendaSubscriptionService;
import com.ssafy.rawfishs.infrastructure.redis.stream.service.SttSubscriptionService;
import com.ssafy.rawfishs.infrastructure.storage.FileStorageClient;
import com.ssafy.rawfishs.presentation.websocket.util.RedisOperator;
import io.livekit.server.AccessToken;
import io.livekit.server.RoomJoin;
import io.livekit.server.RoomName;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.*;

@Service
@RequiredArgsConstructor
public class MeetingService {
    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 8;
    private static final Duration MEETING_CACHE_TTL = Duration.ofDays(1);

    private final MeetingRepository meetingRepository;
    private final UserRepository userRepository;
    private final RedisOperator redisOperator;
    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final AgendaRepository agendaRepository;
    private final SecureRandom random = new SecureRandom();
    private final SttSubscriptionService sttSubscriptionService;
    private final OffAgendaSubscriptionService offAgendaSubscriptionService;
    private final MeetingStateRepository meetingStateRepository;
    private final RestClient aiRestClient;
    private final FileStorageClient fileStorageClient;
    private final JsonMapper jsonMapper;

    @Value("${livekit.api.key}")
    private String liveKitApiKey;

    @Value("${livekit.api.secret}")
    private String liveKitApiSecret;

    @Transactional
    public MeetingCreateDto.Response createMeeting(MeetingCreateDto.Request request, Long userId, String username) {
        String joinCode = generateUniqueJoinCode();

        Meeting meeting = Meeting.builder()
                .title(request.title())
                .description(request.description())
                .isActive(true)
                .joinCode(joinCode)
                .endedAt(null)
                .build();

        Meeting savedMeeting = meetingRepository.saveAndFlush(meeting);
        String joinCodeKey = String.format(MEETING_JOIN_CODE_KEY, joinCode);
        redisOperator.set(joinCodeKey, String.valueOf(savedMeeting.getId()));
        User hostUser = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

        saveHostParticipantCache(savedMeeting.getId(), hostUser, request.nickname());
        String token = createToken(String.valueOf(savedMeeting.getId()), request.nickname());

        LocalTime meetingStartTime = toLocalTimeOrNull(savedMeeting.getCreatedAt());
        LocalTime serverNow = LocalTime.now();

        meetingStateRepository.addMeeting(meeting.getId());

        sttSubscriptionService.subscribe(meeting.getId());
        offAgendaSubscriptionService.subscribe(meeting.getId());

        return new MeetingCreateDto.Response(
                savedMeeting.getId(),
                hostUser.getId(),
                joinCode,
                token,
                request.title(),
                request.description(),
                request.nickname(),
                ParticipantType.HOST,
                meetingStartTime,
                serverNow
        );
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

    @Transactional
    public MeetingReportDto.Response getMeetingReport(Long meetingId) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        MeetingReportDto.AiResponse response = aiRestClient.post()
                .uri("/meetings/{meetingId}/minutes", meetingId)
                .retrieve()
                .body(MeetingReportDto.AiResponse.class);

        if (response == null) {
            throw new BusinessException(ErrorType.AI_RESPONSE_EMPTY);
        }

        meeting.updateReport(response.summary(), response.keyDecisions());

        Map<Long, Agenda> agendaMap = new HashMap<>();
        List<Agenda> agendas = agendaRepository.findAllByMeeting_IdOrderBySortOrderAsc(meetingId);
        for (Agenda agenda : agendas) {
            agendaMap.put(agenda.getId(), agenda);
        }

        if (response.actionItems() != null) {
            for (MeetingReportDto.AiActionItem item : response.actionItems()) {
                Agenda agenda = agendaMap.get(item.agendaId());
                if (agenda != null) {
                    agenda.updateActionItem(item.actionItem());
                }
            }
        }

        return buildReportResponse(meeting, agendas);
    }

    @Transactional(readOnly = true)
    public MeetingReportDto.Response getMeetingReportFromDb(Long meetingId) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        List<Agenda> agendas = agendaRepository.findAllByMeeting_IdOrderBySortOrderAsc(meetingId);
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
                        agenda.getActionItem()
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

        SttMessagesDto.SttMessageDto[] scripts = jsonMapper.readValue(bytes, SttMessagesDto.SttMessageDto[].class);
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

    private String generateUniqueJoinCode() {
        String joinCode = generateJoinCode();
        while (meetingRepository.existsByJoinCode(joinCode)) {
            joinCode = generateJoinCode();
        }
        return joinCode;
    }

    private String generateJoinCode() {
        StringBuilder builder = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            int index = random.nextInt(CODE_CHARS.length());
            builder.append(CODE_CHARS.charAt(index));
        }
        return builder.toString();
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

    private void saveParticipantCache(Long meetingId, Long userId, String nickname, UserType userType, ParticipantType participantType) {
        meetingParticipantStateRepository.saveMeetingParticipant(
                meetingId,
                userId,
                nickname,
                userType.name(),
                participantType.name(),
                MEETING_CACHE_TTL
        );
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

    private LocalTime toLocalTimeOrNull(LocalDateTime dateTime) {
        if (dateTime == null) {
            return null;
        }
        return dateTime.toLocalTime();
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
