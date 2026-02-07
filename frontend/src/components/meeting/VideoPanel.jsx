import React, { useRef, useEffect } from "react";
import {
  Box,
  Stack,
  Typography,
  Chip,
  CircularProgress,
  useMediaQuery,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { MonitorUp, Video } from "lucide-react";
import ParticipantVideoCard from "./ParticipantVideoCard";
import livekitService from "../../services/livekitService";

const VideoPanel = ({
  participants,
  isScreenSharing = false,
  screenSharerId = null,
  mirrorEnabled = true,
  isLoading = false, // 연결 중 로딩 상태
}) => {
  const theme = useTheme();

  // 반응형 breakpoints (One UI 원칙: 화면 크기에 따른 최적화)
  const isXs = useMediaQuery(theme.breakpoints.down('sm'));      // ~600px
  const isSm = useMediaQuery(theme.breakpoints.between('sm', 'md')); // 600~900px
  const isMd = useMediaQuery(theme.breakpoints.between('md', 'lg')); // 900~1200px
  const isLgUp = useMediaQuery(theme.breakpoints.up('lg'));      // 1200px~
  const screenVideoRef = useRef(null);
  const screenAudioRef = useRef(null); // 화면 공유 오디오용

  // 화면 공유 중인 참가자
  const screenSharer = participants.find((p) => p.id === screenSharerId);
  // 나머지 참가자들
  const otherParticipants = participants.filter((p) => p.id !== screenSharerId);

  // 화면 공유 비디오/오디오 attach
  useEffect(() => {
    if (!screenVideoRef.current || !screenSharerId) return;

    const livekitParticipant = livekitService.getParticipantBySid(screenSharerId);
    if (!livekitParticipant) return;

    // Find screen share video track
    if (livekitParticipant.videoTrackPublications) {
      livekitParticipant.videoTrackPublications.forEach(publication => {
        if (publication.source === 'screen_share' && publication.track) {
          // 이미 attached된 경우 skip
          if (screenVideoRef.current.srcObject) {
            const existingTracks = screenVideoRef.current.srcObject.getTracks();
            if (existingTracks.length > 0 && existingTracks[0].id === publication.track.mediaStreamTrack.id) {
              return;
            }
          }

          publication.track.attach(screenVideoRef.current);
          console.log('✅ Screen share video attached');
        }
      });
    }

    // Find screen share audio track (본인이 공유 중이면 재생하지 않음 — 하울링 방지)
    const isLocalScreenShare = participants.find(p => p.id === screenSharerId)?.isLocal;
    if (!isLocalScreenShare && livekitParticipant.audioTrackPublications && screenAudioRef.current) {
      livekitParticipant.audioTrackPublications.forEach(publication => {
        if (publication.source === 'screen_share_audio' && publication.track) {
          publication.track.attach(screenAudioRef.current);
          console.log('✅ Screen share audio attached (remote only)');
        }
      });
    }

    return () => {
      if (screenVideoRef.current && screenVideoRef.current.srcObject) {
        // track.stop()을 호출하지 않고 단순히 detach만 수행
        screenVideoRef.current.srcObject = null;
      }
      if (screenAudioRef.current && screenAudioRef.current.srcObject) {
        screenAudioRef.current.srcObject = null;
      }
    };
  }, [screenSharerId]);

  // 로딩 상태 (연결 중)
  if (isLoading) {
    return (
      <Box
        sx={{
          flex: 1,
          bgcolor: theme.palette.background.default,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 3,
          minWidth: 0,
        }}
      >
        <Box
          sx={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CircularProgress
            size={64}
            thickness={2}
            sx={{
              color: theme.palette.primary.main,
            }}
          />
          <Box
            sx={{
              position: "absolute",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 40,
              height: 40,
              borderRadius: "50%",
              bgcolor: alpha(theme.palette.primary.main, 0.1),
            }}
          >
            <Video size={20} color={theme.palette.primary.main} />
          </Box>
        </Box>
        <Stack spacing={0.5} alignItems="center">
          <Typography
            sx={{
              fontSize: "16px",
              fontWeight: 600,
              color: theme.palette.text.primary,
            }}
          >
            회의에 연결하는 중...
          </Typography>
          <Typography
            sx={{
              fontSize: "13px",
              color: theme.palette.text.secondary,
            }}
          >
            카메라와 마이크를 준비하고 있습니다
          </Typography>
        </Stack>
      </Box>
    );
  }

  // 화면 공유 모드
  if (isScreenSharing && screenSharer) {
    // 작은 화면에서는 세로 레이아웃 (One UI: 한 손 조작 최적화)
    const isSmallScreen = isXs || isSm;

    return (
      <Box
        sx={{
          flex: 1,
          bgcolor: theme.palette.background.default,
          display: "flex",
          flexDirection: isSmallScreen ? "column" : "row",
          gap: { xs: 1, sm: 1.5, md: 2 },
          p: { xs: 1, sm: 1.5, md: 2 },
          overflow: "hidden",
          minWidth: 0,
        }}
      >
        {/* 화면 공유 메인 영역 */}
        <Box
          sx={{
            flex: 1,
            bgcolor: "#000000",
            borderRadius: { xs: "12px", md: "16px" },
            overflow: "hidden",
            border: `2px solid ${theme.palette.primary.main}`,
            boxShadow: `0 0 32px ${alpha(theme.palette.primary.main, 0.3)}`,
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: isSmallScreen ? "50%" : "auto",
          }}
        >
          {/* 실제 화면 공유 비디오 */}
          <video
            ref={screenVideoRef}
            autoPlay
            playsInline
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
            }}
          />
          {/* 화면 공유 오디오 (시스템/탭 소리) */}
          <audio ref={screenAudioRef} autoPlay playsInline />

          {/* 공유자 정보 */}
          <Box
            sx={{
              position: "absolute",
              top: { xs: 8, md: 16 },
              left: { xs: 8, md: 16 },
            }}
          >
            <Chip
              icon={<MonitorUp size={isXs ? 14 : 16} />}
              label={isXs ? screenSharer.name : `${screenSharer.name} - 화면 공유 중`}
              sx={{
                bgcolor: alpha(theme.palette.primary.main, 0.95),
                color: "white",
                fontWeight: 600,
                fontSize: { xs: "12px", md: "14px" },
                height: { xs: "28px", md: "36px" },
                px: { xs: 0.5, md: 1 },
                backdropFilter: "blur(8px)",
              }}
            />
          </Box>
        </Box>

        {/* 참가자 썸네일 - 작은 화면에서는 가로 스크롤, 큰 화면에서는 세로 사이드바 */}
        <Box
          sx={{
            width: isSmallScreen ? "100%" : "240px",
            height: isSmallScreen ? "120px" : "auto",
            display: "flex",
            flexDirection: isSmallScreen ? "row" : "column",
            gap: 1.5,
            overflow: "auto",
            flexShrink: 0,
            "&::-webkit-scrollbar": {
              width: isSmallScreen ? "0" : "6px",
              height: isSmallScreen ? "6px" : "0",
            },
            "&::-webkit-scrollbar-track": {
              background: "transparent",
            },
            "&::-webkit-scrollbar-thumb": {
              background: "#374151",
              borderRadius: "3px",
            },
          }}
        >
          {participants.map((participant) => (
            <Box
              key={participant.id}
              sx={{
                minWidth: isSmallScreen ? "140px" : "auto",
                flexShrink: 0,
              }}
            >
              <ParticipantVideoCard
                participant={participant}
                compact
                mirrorEnabled={mirrorEnabled}
              />
            </Box>
          ))}
        </Box>
      </Box>
    );
  }

  // 일반 그리드 모드
  // 화면 크기 + 참가자 수에 따라 그리드 열 개수 결정 (One UI 반응형)
  const getGridColumns = () => {
    const count = participants.length;

    // 모바일 (xs): 항상 1열
    if (isXs) {
      return 1;
    }

    // 태블릿 세로 (sm): 최대 2열
    if (isSm) {
      return count === 1 ? 1 : 2;
    }

    // 태블릿 가로 (md): 최대 2열
    if (isMd) {
      return count === 1 ? 1 : 2;
    }

    // 데스크톱 (lg+): 참가자 수에 따라 결정
    if (count === 1) return 1;
    if (count === 2) return 2;
    if (count <= 4) return 2;
    if (count <= 6) return 3;
    if (count <= 9) return 3;
    if (count <= 12) return 4;
    return 4;
  };

  const gridColumns = getGridColumns();
  const count = participants.length;
  const rows = Math.ceil(count / gridColumns);

  // 커스텀 스크롤바 스타일
  const scrollbarStyles = {
    "&::-webkit-scrollbar": {
      width: "8px",
      height: "8px",
    },
    "&::-webkit-scrollbar-track": {
      background: "transparent",
      borderRadius: "4px",
    },
    "&::-webkit-scrollbar-thumb": {
      background: alpha(theme.palette.text.primary, 0.2),
      borderRadius: "4px",
      "&:hover": {
        background: alpha(theme.palette.text.primary, 0.3),
      },
    },
    // Firefox
    scrollbarWidth: "thin",
    scrollbarColor: `${alpha(theme.palette.text.primary, 0.2)} transparent`,
  };

  return (
    <Box
      sx={{
        flex: 1,
        bgcolor: theme.palette.background.default,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      <Box
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          p: { xs: 1, sm: 1.5, md: 2 },
          overflowX: "hidden", // 가로 스크롤 절대 금지
          overflowY: "auto",   // 세로 스크롤만 허용
          ...scrollbarStyles,
        }}
      >
        <Box
          sx={{
            display: "grid",
            // minmax(0, 1fr): 컨테이너가 좁아지면 열도 줄어듦 (가로 스크롤 방지)
            gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
            gap: { xs: 1, sm: 1.5, md: 2 },
            width: "100%",
            maxWidth: count === 1 ? "800px" : count === 2 ? "1200px" : "none",
            margin: "auto", // 컨텐츠가 작을 때 중앙 배치
          }}
        >
          {participants.map((participant) => (
            <Box
              key={participant.id}
              sx={{
                aspectRatio: "16 / 9",
                minHeight: 0, // 최소 높이 제한 없음 (컨테이너에 맞춰 줄어듦)
              }}
            >
              <ParticipantVideoCard
                participant={participant}
                mirrorEnabled={mirrorEnabled}
              />
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
};

export default VideoPanel;
