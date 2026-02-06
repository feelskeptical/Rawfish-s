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

  // Attach LiveKit or OpenVidu stream to video element
  // ⚠️ Only re-run when participant ID or camera state changes (NOT when isSpeaking changes)
  useEffect(() => {
    if (!participant) return;

    // ✅ LiveKit mode - lookup participant by SID from livekitService
    const livekitParticipant = livekitService.getParticipantBySid(participant.id);

    if (DEBUG_MODE) {
      console.log(`🎥 [${participant.name}] Participant info:`, {
        id: participant.id,
        isLocal: participant.isLocal,
        isCameraOn: participant.isCameraOn,
        isMicOn: participant.isMicOn,
        livekitParticipant: !!livekitParticipant,
        hasVideoTracks: livekitParticipant?.videoTrackPublications ? true : false,
        videoTracksSize: livekitParticipant?.videoTrackPublications?.size,
        hasAudioTracks: livekitParticipant?.audioTrackPublications ? true : false,
        audioTracksSize: livekitParticipant?.audioTrackPublications?.size,
      });

      // 🔍 LiveKit participant 객체 자체를 출력
      if (!participant.isLocal && livekitParticipant) {
        console.log(`🔍 [${participant.name}] Raw LiveKit participant:`, livekitParticipant);
        console.log(`🔍 [${participant.name}] videoTrackPublications type:`, typeof livekitParticipant.videoTrackPublications);
        console.log(`🔍 [${participant.name}] videoTrackPublications:`, livekitParticipant.videoTrackPublications);
        console.log(`🔍 [${participant.name}] audioTrackPublications:`, livekitParticipant.audioTrackPublications);
      }
    }

    if (livekitParticipant) {
      const videoElement = videoRef.current;
      const audioElement = audioRef.current;

      if (!videoElement) return;

      // ✅ For local participant, use direct track reference from livekitService
      if (participant.isLocal && participant.isCameraOn) {
        const localVideoTrack = livekitService.localVideoTrack;
        if (localVideoTrack) {
          localVideoTrack.attach(videoElement);
        } else if (DEBUG_MODE) {
          console.warn(`⚠️ [${participant.name}] Local video track not found`);
        }
      }
      // ✅ For remote participants, use videoTrackPublications from participant
      else if (!participant.isLocal && livekitParticipant.videoTrackPublications && participant.isCameraOn) {
        // 카메라 트랙만 선택 (screen_share 제외), 그리고 살아있는 트랙 우선
        const allVideoPublications = Array.from(livekitParticipant.videoTrackPublications.values());

        // source가 'camera'인 publication 필터링 (screen_share 제외)
        const cameraPublications = allVideoPublications.filter(pub => pub.source === 'camera');

        // 살아있는 트랙 (readyState === 'live') 우선 선택
        let videoPublication = cameraPublications.find(
          pub => pub.track?.mediaStreamTrack?.readyState === 'live'
        );

        // 살아있는 트랙이 없으면 첫 번째 카메라 publication 사용
        if (!videoPublication && cameraPublications.length > 0) {
          videoPublication = cameraPublications[0];
        }

        if (DEBUG_MODE) {
          console.log(`🎥 [${participant.name}] Remote video publication:`, {
            totalPublications: allVideoPublications.length,
            cameraPublications: cameraPublications.length,
            selectedPublication: !!videoPublication,
            hasTrack: !!videoPublication?.track,
            trackState: videoPublication?.track?.mediaStreamTrack?.readyState,
            isSubscribed: videoPublication?.isSubscribed,
            trackSid: videoPublication?.trackSid,
          });
        }

        if (videoPublication && videoPublication.track) {
          const videoTrack = videoPublication.track;
          // 트랙이 살아있는지 확인
          if (videoTrack.mediaStreamTrack?.readyState === 'live') {
            videoTrack.attach(videoElement);
            if (DEBUG_MODE) console.log(`✅ [${participant.name}] Remote video attached (state: live)`);
          } else {
            if (DEBUG_MODE) console.warn(`⚠️ [${participant.name}] Remote video track is ended, skipping attach`);
          }
        } else {
          if (DEBUG_MODE) console.warn(`⚠️ [${participant.name}] No remote camera track available`);
        }
      }

      // Get audio track (for remote participants only - local audio causes echo)
      if (!participant.isLocal && audioElement && livekitParticipant.audioTrackPublications) {
        const audioPublication = Array.from(livekitParticipant.audioTrackPublications.values())[0];

        if (DEBUG_MODE) {
          console.log(`🔊 [${participant.name}] Audio publication info:`, {
            hasPublication: !!audioPublication,
            hasTrack: !!audioPublication?.track,
            isSubscribed: audioPublication?.isSubscribed,
            trackSid: audioPublication?.trackSid,
            isMuted: audioPublication?.isMuted,
            audioElement: !!audioElement,
          });
        }

        if (audioPublication && audioPublication.track) {
          const audioTrack = audioPublication.track;
          audioTrack.attach(audioElement);

          // 오디오 엘리먼트 상태 확인
          if (DEBUG_MODE) {
            console.log(`✅ [${participant.name}] Remote audio attached`, {
              audioElementSrcObject: !!audioElement.srcObject,
              audioElementMuted: audioElement.muted,
              audioElementVolume: audioElement.volume,
            });
          }
        } else {
          if (DEBUG_MODE) {
            console.warn(`⚠️ [${participant.name}] No remote audio track available`, {
              hasPublication: !!audioPublication,
              hasTrack: !!audioPublication?.track,
            });
          }
        }
      } else {
        if (DEBUG_MODE && !participant.isLocal) {
          console.warn(`⚠️ [${participant.name}] Audio attach failed:`, {
            hasAudioElement: !!audioElement,
            hasAudioTrackPublications: !!livekitParticipant.audioTrackPublications,
            audioTrackPublicationsSize: livekitParticipant.audioTrackPublications?.size,
          });
        }
      }

      return () => {
        // Cleanup: detach tracks (DO NOT stop() - that would end the track globally!)
        // 트랙은 stop()하지 않음! stop()하면 전역적으로 트랙이 종료됨
        if (videoElement.srcObject) {
          videoElement.srcObject = null;
        }
        if (audioElement && audioElement.srcObject) {
          audioElement.srcObject = null;
        }
      };
    }

    // ⚠️ Legacy OpenVidu mode - participant.streamManager exists
    else if (participant.streamManager) {
      if (participant.streamManager && videoRef.current && participant.isCameraOn) {
        participant.streamManager.addVideoElement(videoRef.current);
      }

      return () => {
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      };
    }
  }, [participant?.id, participant?.isCameraOn, participant?.isLocal]); // ✅ Only re-run when these specific props change

  // 마이크가 켜져 있고 발화 중일 때만 테두리 표시
  const showSpeakingIndicator = participant.isMicOn && participant.isSpeaking;

  return (
    <Box
      sx={{
        position: 'relative',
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
        aspectRatio: compact ? '16 / 9' : '4 / 3',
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
