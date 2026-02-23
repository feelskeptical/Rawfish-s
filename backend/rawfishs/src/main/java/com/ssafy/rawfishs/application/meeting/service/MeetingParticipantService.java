package com.ssafy.rawfishs.application.meeting.service;

import com.ssafy.rawfishs.application.meeting.dto.MeetingJoinDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingLeaveDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingParticipantsDto;
import com.ssafy.rawfishs.application.meeting.dto.MeetingQueueDto;
import com.ssafy.rawfishs.common.exception.BusinessException;
import com.ssafy.rawfishs.common.response.converter.JsonConverter;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import com.ssafy.rawfishs.domain.meeting.entity.Meeting;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingQueueRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingRepository;
import com.ssafy.rawfishs.domain.meeting.repository.MeetingStateRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.entity.MeetingParticipant;
import com.ssafy.rawfishs.domain.meetingparticipant.model.MeetingParticipantState;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantRepository;
import com.ssafy.rawfishs.domain.meetingparticipant.repository.MeetingParticipantStateRepository;
import com.ssafy.rawfishs.domain.user.entity.User;
import com.ssafy.rawfishs.domain.user.repository.UserRepository;
import com.ssafy.rawfishs.infrastructure.livekit.LiveKitTokenGenerator;
import com.ssafy.rawfishs.infrastructure.redis.pubsub.service.RedisPubSubService;
import com.ssafy.rawfishs.presentation.websocket.exception.WebSocketException;
import com.ssafy.rawfishs.presentation.websocket.meeting.dto.MeetingDto;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import static com.ssafy.rawfishs.domain.meetingparticipant.type.ParticipantType.HOST;
import static com.ssafy.rawfishs.domain.user.type.UserType.USER;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PRIVATE_CHANNEL;
import static com.ssafy.rawfishs.presentation.websocket.constants.WebSocketConstants.MEETING_PUBLIC_CHANNEL;

@RequiredArgsConstructor
@Service
public class MeetingParticipantService {
    private static final String SQL = """
            insert into meeting_participant(nickname, participant_type, user_id, meeting_id, created_at, modified_at)
            values(?,?,?,?,?,?)
            """;

    private final MeetingParticipantStateRepository meetingParticipantStateRepository;
    private final MeetingRepository meetingRepository;
    private final MeetingQueueService meetingQueueService;
    private final MeetingQueueRepository meetingQueueRepository;
    private final MeetingStateRepository meetingStateRepository;
    private final UserRepository userRepository;
    private final MeetingParticipantRepository meetingParticipantRepository;
    private final LiveKitTokenGenerator liveKitTokenGenerator;
    private final SimpMessageSendingOperations messageTemplate;
    private final RedisPubSubService pubSubService;
    private final JsonConverter jsonConverter;
    private final JdbcTemplate jdbcTemplate;

    public void syncMeetingParticipants(Long meetingId, MeetingDto.Request request, String username) {
        List<MeetingParticipantsDto.ParticipantInfo> participantInfos = getAllMeetingParticipants(meetingId);

        MeetingParticipantsDto.Response payload = MeetingParticipantsDto.Response.of(participantInfos);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        messageTemplate.convertAndSendToUser(username, "/queue" + MEETING_PRIVATE_CHANNEL, response);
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

        Long joinUserId = isGuest ? generateGuestUserId(meeting.getId()) : userId;

        MeetingParticipantState participant = isGuest ?
                MeetingParticipantState.createGuestParticipant(joinUserId, request.nickname())
                : MeetingParticipantState.createUserParticipant(joinUserId, request.nickname());

        saveMeetingParticipant(meeting.getId(), joinUserId, participant);

        String livekitToken = liveKitTokenGenerator.generateToken(meeting.getId().toString(), request.nickname());

        return MeetingJoinDto.JoinResponse.of(meeting, joinUserId, livekitToken);
    }

    @Transactional
    public void leaveMeeting(Long meetingId, MeetingDto.Request request, Long userId) {
        MeetingParticipantState meetingParticipantState = meetingParticipantStateRepository.findByMeetingIdAndUserId(meetingId, userId)
                .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_PARTICIPANT_NOT_FOUND));

        // 인증한 사용자인 경우, 참석자 정보 db에 저장
        if (USER == meetingParticipantState.userType()) {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new WebSocketException(ErrorType.USER_NOT_FOUND));

            Meeting meeting = meetingRepository.findById(meetingId)
                    .orElseThrow(() -> new WebSocketException(ErrorType.MEETING_NOT_FOUND));

            MeetingParticipant meetingParticipant = meetingParticipantState.toEntity(user, meeting);
            meetingParticipantRepository.save(meetingParticipant);
        }

        //레디스 데이터 삭제
        // 발언 대기열 삭제
        if (meetingQueueRepository.existsByMeetingIdAndUserId(meetingId, userId)) {
            meetingQueueRepository.deleteMeetingQueue(meetingId, userId);
        }

        // 회의 참가자 관련 정보 삭제
        deleteMeetingParticipantState(meetingId, userId);

        // 응답 구성
        // 회의 참여자 상태
        List<MeetingParticipantsDto.ParticipantInfo> meetingParticipants = getAllMeetingParticipants(meetingId);

        // 현재 발언 대기열 상태
        List<MeetingQueueDto.QueueUserDto> meetingQueueUsers = meetingQueueService.getAllQueueUsers(meetingId);

        MeetingLeaveDto.Response payload = MeetingLeaveDto.Response.of(meetingParticipants, meetingQueueUsers);
        MeetingDto.Response response = MeetingDto.Response.of(request.eventType(), payload);

        pubSubService.publish(MEETING_PUBLIC_CHANNEL + meetingId, jsonConverter.serialize(response));
    }

    public List<MeetingParticipantsDto.ParticipantInfo> getAllMeetingParticipants(Long meetingId) {
        List<MeetingParticipantState> meetingParticipantStates = meetingParticipantStateRepository.findAll(meetingId);

        return meetingParticipantStates.stream()
                .map(MeetingParticipantsDto.ParticipantInfo::from)
                .toList();
    }

    public void saveMeetingParticipant(Long meetingId, Long userId, MeetingParticipantState meetingParticipantState) {
        meetingParticipantStateRepository.saveMeetingParticipants(meetingId, userId);
        meetingParticipantStateRepository.saveUserCurrentMeeting(userId, meetingId);
        meetingParticipantStateRepository.saveMeetingUser(meetingId, userId, meetingParticipantState);
        meetingParticipantStateRepository.saveMeetingParticipantCount(meetingId, userId);
    }

    @Transactional
    public void saveMeetingParticipants(Meeting meeting) {
        List<MeetingParticipantState> states = meetingParticipantStateRepository.findAll(meeting.getId());

        List<MeetingParticipant> participants = states.stream()
                .filter(state -> USER == state.userType())
                .map(state -> {
                    User user = userRepository.findById(state.userId())
                            .orElseThrow(() -> new BusinessException(ErrorType.USER_NOT_FOUND));

                    return state.toEntity(user, meeting);
                })
                .toList();

        meetingParticipantRepository.saveAll(participants);
    }

    @Transactional
    public void saveMeetingParticipantsImproved(Meeting meeting) {
        List<MeetingParticipantState> states = meetingParticipantStateRepository.findAll(meeting.getId());

        List<MeetingParticipant> meetingParticipants = getMeetingParticipants(meeting, states);

        jdbcTemplate.batchUpdate(SQL,
                new BatchPreparedStatementSetter() {
                    @Override
                    public void setValues(PreparedStatement ps, int i) throws SQLException {
                        MeetingParticipant meetingParticipant = meetingParticipants.get(i);
                        ps.setString(1, meetingParticipant.getNickname());
                        ps.setString(2, meetingParticipant.getParticipantType().name());
                        ps.setLong(3, meetingParticipant.getUser().getId());
                        ps.setLong(4, meetingParticipant.getMeeting().getId());
                        ps.setTimestamp(5, Timestamp.valueOf(LocalDateTime.now()));
                        ps.setTimestamp(6, Timestamp.valueOf(LocalDateTime.now()));
                    }

                    @Override
                    public int getBatchSize() {
                        return meetingParticipants.size();
                    }
                });
    }

    /**
     * Redis 참가자 상태 전체 정리
     */
    public void cleanupParticipantStates(Long meetingId) {
        List<MeetingParticipantState> states = meetingParticipantStateRepository.findAll(meetingId);

        states.forEach(state -> {
            meetingParticipantStateRepository.deleteUserCurrentMeeting(state.userId());
            meetingParticipantStateRepository.deleteMeetingUser(meetingId, state.userId());
        });

        meetingParticipantStateRepository.deleteMeetingParticipants(meetingId);
    }

    private Meeting getActiveMeetingByJoinCode(String joinCode) {
        Long meetingId = meetingStateRepository.findByJoinCode(joinCode);

        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new BusinessException(ErrorType.MEETING_NOT_FOUND));

        if (!meeting.isActive() || meeting.getEndedAt() != null) {
            throw new BusinessException(ErrorType.MEETING_NOT_ACTIVE);
        }

        return meeting;
    }

    private void deleteMeetingParticipantState(Long meetingId, Long userId) {
        meetingParticipantStateRepository.deleteUserCurrentMeeting(userId);
        meetingParticipantStateRepository.deleteMeetingUser(meetingId, userId);
        meetingParticipantStateRepository.deleteMeetingParticipants(meetingId, userId);
    }

    private Long generateGuestUserId(Long meetingId) {
        long guestId;

        do {
            guestId = UUID.randomUUID().getMostSignificantBits() & Long.MAX_VALUE;
        } while (meetingParticipantStateRepository.existsMeetingUser(guestId, meetingId));

        return guestId;
    }

    private List<MeetingParticipant> getMeetingParticipants(Meeting meeting, List<MeetingParticipantState> states) {
        Map<Long, MeetingParticipantState> userParticipantMap = getUserParticipantMap(states);

        List<User> users = userRepository.findAllById(userParticipantMap.keySet());

        Map<Long, User> userMap = getUserMap(users);

        return getMeetingParticipantList(meeting, userParticipantMap, userMap);
    }

    private static List<MeetingParticipant> getMeetingParticipantList(Meeting meeting, Map<Long, MeetingParticipantState> userParticipantMap, Map<Long, User> userMap) {
        return userParticipantMap.values().stream()
                .map(userParticipant -> {
                    User user = userMap.get(userParticipant.userId());
                    return userParticipant.toEntity(user, meeting);
                })
                .toList();
    }

    private static Map<Long, User> getUserMap(List<User> users) {
        return users.stream()
                .collect(Collectors.toMap(
                        User::getId,
                        Function.identity()
                ));
    }

    private static Map<Long, MeetingParticipantState> getUserParticipantMap(List<MeetingParticipantState> states) {
        return states.stream()
                .filter(state -> USER == state.userType())
                .collect(Collectors.toMap(
                        MeetingParticipantState::userId,
                        Function.identity()
                ));
    }
}
