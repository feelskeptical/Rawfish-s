import { useEffect, useRef } from 'react';
import { Box, Typography, Chip, useTheme, useMediaQuery, alpha } from '@mui/material';
import { Mic, MicOff, VideoOff } from 'lucide-react';
import { Track } from 'livekit-client';
import livekitService from '../../services/livekitService';

const DEBUG_MODE = import.meta.env.MODE === 'development' && true; // Set to true to enable debug logs

/**
 * ParticipantVideoCard - Renders video/audio for LiveKit participant
 *
 * Supports both legacy OpenVidu (streamManager) and new LiveKit (SID-based lookup)
 */
const ParticipantVideoCard = ({ participant, compact = false, mirrorEnabled = true }) => {
  const theme = useTheme();
  const videoRef = useRef(null);
  const audioRef = useRef(null);

  // 반응형: 작은 화면에서 아이콘/텍스트 크기 축소
  const isSmallScreen = useMediaQuery('(max-width: 900px)');
  const isVerySmall = useMediaQuery('(max-width: 600px)');

  // 비디오 트랙 attach (카메라 상태 변경 시에만 재실행)
  useEffect(() => {
    if (!participant) return;

    const livekitParticipant = livekitService.getParticipantBySid(participant.id);
    if (!livekitParticipant) return;

    const videoElement = videoRef.current;
    if (!videoElement) return;

    let attachedTrack = null;

    // 로컬 참가자: livekitService에서 직접 트랙 참조
    if (participant.isLocal && participant.isCameraOn) {
      const localVideoTrack = livekitService.localVideoTrack;
      if (localVideoTrack) {
        localVideoTrack.attach(videoElement);
        attachedTrack = localVideoTrack;
      }
    }
    // 원격 참가자: 카메라 트랙만 선택 (screen_share 제외)
    else if (!participant.isLocal && participant.isCameraOn && livekitParticipant.videoTrackPublications) {
      const cameraPublications = Array.from(livekitParticipant.videoTrackPublications.values())
        .filter(pub => pub.source === 'camera');

      const videoPublication = cameraPublications.find(
        pub => pub.track?.mediaStreamTrack?.readyState === 'live'
      ) || cameraPublications[0];

      if (videoPublication?.track?.mediaStreamTrack?.readyState === 'live') {
        videoPublication.track.attach(videoElement);
        attachedTrack = videoPublication.track;
      }
    }

    return () => {
      if (attachedTrack) {
        attachedTrack.detach(videoElement);
      } else if (videoElement.srcObject) {
        videoElement.srcObject = null;
      }
    };
  }, [participant?.id, participant?.isCameraOn, participant?.isLocal]);

  // 오디오 트랙 attach (마이크 상태 변경 시에도 재실행 — 비디오와 분리)
  useEffect(() => {
    if (!participant || participant.isLocal) return;

    const livekitParticipant = livekitService.getParticipantBySid(participant.id);
    if (!livekitParticipant) return;

    const audioElement = audioRef.current;
    if (!audioElement || !livekitParticipant.audioTrackPublications) return;

    let attachedTrack = null;

    // microphone 소스만 선택 (screen_share_audio 제외)
    const micPublication = Array.from(livekitParticipant.audioTrackPublications.values())
      .find(pub => pub.source === 'microphone' && pub.track);

    if (micPublication?.track) {
      micPublication.track.attach(audioElement);
      attachedTrack = micPublication.track;
      if (DEBUG_MODE) {
        console.log(`✅ [${participant.name}] Remote audio attached (source: microphone)`);
      }
    } else if (DEBUG_MODE) {
      console.warn(`⚠️ [${participant.name}] No microphone track available`);
    }

    return () => {
      if (attachedTrack) {
        attachedTrack.detach(audioElement);
      } else if (audioElement.srcObject) {
        audioElement.srcObject = null;
      }
    };
  }, [participant?.id, participant?.isMicOn, participant?.isLocal]);

  // 마이크가 켜져 있고 발화 중일 때만 테두리 표시
  const showSpeakingIndicator = participant.isMicOn && participant.isSpeaking;

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height: '100%',
        bgcolor: theme.palette.background.card,
        borderRadius: compact ? '12px' : '16px',
        overflow: 'hidden',
        border: showSpeakingIndicator
          ? `3px solid ${theme.palette.primary.main}`
          : '2px solid transparent',
        boxShadow: showSpeakingIndicator
          ? `0 0 32px ${alpha(theme.palette.primary.main, 0.4)}`
          : '0 2px 8px rgba(0, 0, 0, 0.3)',
        transition: 'all 0.3s ease',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: participant.isCameraOn
          ? 'linear-gradient(135deg, #1e293b 0%, #334155 100%)'
          : theme.palette.background.card,
      }}
    >
      {/* Video element */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={participant.isLocal} // Mute local video to prevent echo
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: participant.isCameraOn ? 'block' : 'none',
          transform: participant.isLocal && mirrorEnabled ? 'scaleX(-1)' : 'none',
        }}
      />

      {/* Audio element (for remote participants only) */}
      {!participant.isLocal && (
        <audio ref={audioRef} autoPlay playsInline />
      )}

      {/* Camera off placeholder - 반응형 크기 */}
      {!participant.isCameraOn && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: isVerySmall ? 0.5 : compact ? 1 : 2,
          }}
        >
          <VideoOff
            size={isVerySmall ? 24 : isSmallScreen ? 32 : compact ? 32 : 48}
            color={theme.palette.text.secondary}
          />
          <Typography
            sx={{
              fontSize: isVerySmall ? '10px' : isSmallScreen ? '11px' : compact ? '12px' : '14px',
              color: theme.palette.text.secondary,
            }}
          >
            카메라 꺼짐
          </Typography>
        </Box>
      )}

      {/* Participant name */}
      <Box
        sx={{
          position: 'absolute',
          bottom: compact ? 8 : 12,
          left: compact ? 8 : 12,
          right: compact ? 8 : 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Chip
          label={participant.name}
          size="small"
          sx={{
            bgcolor: alpha(theme.palette.background.default, 0.9),
            color: theme.palette.text.primary,
            fontWeight: 500,
            fontSize: compact ? '0.7rem' : '0.75rem',
            height: compact ? 20 : 24,
            backdropFilter: 'blur(8px)',
          }}
        />

        {/* Microphone indicator */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: compact ? 20 : 24,
            height: compact ? 20 : 24,
            borderRadius: '50%',
            bgcolor: participant.isMicOn
              ? alpha(theme.palette.success.main, 0.2)
              : alpha(theme.palette.error.main, 0.2),
            border: `1.5px solid ${
              participant.isMicOn
                ? theme.palette.success.main
                : theme.palette.error.main
            }`,
          }}
        >
          {participant.isMicOn ? (
            <Mic size={compact ? 10 : 12} color={theme.palette.success.main} />
          ) : (
            <MicOff size={compact ? 10 : 12} color={theme.palette.error.main} />
          )}
        </Box>
      </Box>

      {/* Local indicator */}
      {participant.isLocal && (
        <Chip
          label="나"
          size="small"
          color="primary"
          sx={{
            position: 'absolute',
            top: compact ? 8 : 12,
            right: compact ? 8 : 12,
            fontSize: compact ? '0.65rem' : '0.7rem',
            height: compact ? 18 : 20,
            fontWeight: 600,
          }}
        />
      )}
    </Box>
  );
};

export default ParticipantVideoCard;
