import React, { useRef, useEffect } from "react";
import {
  Box,
  Stack,
  Typography,
  Avatar,
  IconButton,
  Chip,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { Mic, MicOff, Video, MonitorUp } from "lucide-react";

const VideoPanel = ({
  participants,
  isScreenSharing = false,
  screenSharerId = null,
}) => {
  const theme = useTheme();
  // 화면 공유 중인 참가자
  const screenSharer = participants.find((p) => p.id === screenSharerId);
  // 나머지 참가자들
  const otherParticipants = participants.filter((p) => p.id !== screenSharerId);

  // 화면 공유 모드
  if (isScreenSharing && screenSharer) {
    return (
      <Box
        sx={{
          flex: 1,
          bgcolor: theme.palette.background.default,
          display: "flex",
          gap: 2,
          p: 2,
          overflow: "hidden",
          minWidth: 0,
        }}
      >
        {/* 화면 공유 메인 영역 */}
        <Box
          sx={{
            flex: 1,
            bgcolor: "#000000",
            borderRadius: "16px",
            overflow: "hidden",
            border: `2px solid ${theme.palette.primary.main}`,
            boxShadow: `0 0 32px ${alpha(theme.palette.primary.main, 0.3)}`,
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* 화면 공유 표시 */}
          <Stack alignItems="center" spacing={3}>
            <MonitorUp size={80} color={theme.palette.primary.main} />
            <Stack alignItems="center" spacing={1}>
              <Typography
                sx={{ fontSize: "24px", fontWeight: 700, color: "white" }}
              >
                {screenSharer.name}님이 화면을 공유 중입니다
              </Typography>
              <Typography
                sx={{ fontSize: "14px", color: theme.palette.text.hint }}
              >
                실제 화면 공유 시 이 영역에 공유 화면이 표시됩니다
              </Typography>
            </Stack>
          </Stack>

          {/* 공유자 정보 */}
          <Box
            sx={{
              position: "absolute",
              top: 16,
              left: 16,
            }}
          >
            <Chip
              icon={<MonitorUp size={16} />}
              label={`${screenSharer.name} - 화면 공유 중`}
              sx={{
                bgcolor: alpha(theme.palette.primary.main, 0.95),
                color: "white",
                fontWeight: 600,
                fontSize: "14px",
                height: "36px",
                px: 1,
                backdropFilter: "blur(8px)",
              }}
            />
          </Box>
        </Box>

        {/* 참가자 썸네일 사이드바 */}
        <Box
          sx={{
            width: "240px",
            display: "flex",
            flexDirection: "column",
            gap: 1.5,
            overflow: "auto",
            "&::-webkit-scrollbar": {
              width: "6px",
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
            <ParticipantThumbnail
              key={participant.id}
              participant={participant}
              compact
            />
          ))}
        </Box>
      </Box>
    );
  }

  // 일반 그리드 모드
  // 참가자 수에 따라 최대 너비 동적 조정
  const getMaxWidth = () => {
    if (participants.length === 1) return "400px";
    if (participants.length === 2) return "500px";
    if (participants.length <= 4) return "600px";
    return "1fr";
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
          display: "grid",
          gridTemplateColumns: `repeat(auto-fit, minmax(280px, ${getMaxWidth()}))`,
          gridAutoRows: "min-content",
          alignContent: "center",
          justifyContent: "center",
          gap: 2,
          p: 2,
          overflow: "auto",
          "&::-webkit-scrollbar": {
            width: "8px",
            height: "8px",
          },
          "&::-webkit-scrollbar-track": {
            background: "transparent",
          },
          "&::-webkit-scrollbar-thumb": {
            background: "#374151",
            borderRadius: "4px",
          },
        }}
      >
        {participants.map((participant) => (
          <ParticipantThumbnail
            key={participant.id}
            participant={participant}
          />
        ))}
      </Box>
    </Box>
  );
};

// 참가자 썸네일 컴포넌트
const ParticipantThumbnail = ({ participant, compact = false }) => {
  const theme = useTheme();
  const videoRef = useRef(null);

  // Attach OpenVidu stream to video element
  useEffect(() => {
    if (participant.streamManager && videoRef.current && participant.isCameraOn) {
      participant.streamManager.addVideoElement(videoRef.current);
    }

    return () => {
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [participant.streamManager, participant.isCameraOn]);

  return (
    <Box
      sx={{
        position: "relative",
        bgcolor: theme.palette.background.card,
        borderRadius: compact ? "12px" : "16px",
        overflow: "hidden",
        border: participant.isSpeaking
          ? `3px solid ${theme.palette.primary.main}`
          : "2px solid transparent",
        boxShadow: participant.isSpeaking
          ? `0 0 32px ${alpha(theme.palette.primary.main, 0.4)}`
          : "0 2px 8px rgba(0, 0, 0, 0.3)",
        transition: "all 0.3s ease",
        aspectRatio: compact ? "16 / 9" : "4 / 3",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: participant.isCameraOn
          ? "linear-gradient(135deg, #1e293b 0%, #334155 100%)"
          : theme.palette.background.card,
        flexShrink: 0,
      }}
    >
      {/* 비디오 영역 */}
      {participant.isCameraOn ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={participant.isLocal}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: participant.isLocal ? "scaleX(-1)" : "none",
          }}
        />
      ) : (
        <Stack alignItems="center" spacing={compact ? 1 : 2}>
          <Avatar
            sx={{
              width: compact ? 48 : 80,
              height: compact ? 48 : 80,
              background: `linear-gradient(135deg, ${theme.palette.primary.main} 10%, #fffdb7 100%)`,
              fontSize: compact ? "20px" : "32px",
              fontWeight: 700,
            }}
          >
            {participant.name[0]}
          </Avatar>
          {!compact && (
            <Typography
              sx={{ fontSize: "14px", color: theme.palette.text.hint }}
            >
              카메라 꺼짐
            </Typography>
          )}
        </Stack>
      )}

      {/* 하단 정보 오버레이 */}
      <Box
        sx={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          p: compact ? 1.5 : 2,
          background:
            "linear-gradient(to top, rgba(0, 0, 0, 0.85) 0%, transparent 100%)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
        }}
      >
        <Stack spacing={0.25}>
          <Typography
            sx={{
              fontSize: compact ? "13px" : "16px",
              fontWeight: 700,
              color: "white",
              textShadow: "0 2px 4px rgba(0, 0, 0, 0.5)",
            }}
          >
            {participant.name}
          </Typography>
        </Stack>

        <IconButton
          size="small"
          sx={{
            width: compact ? 32 : 40,
            height: compact ? 32 : 40,
            bgcolor: participant.isMicOn
              ? alpha(theme.palette.success.main, 0.2)
              : alpha(theme.palette.error.main, 0.3),
            backdropFilter: "blur(8px)",
            "&:hover": {
              bgcolor: participant.isMicOn
                ? alpha(theme.palette.success.main, 0.3)
                : alpha(theme.palette.error.main, 0.4),
            },
          }}
        >
          {participant.isMicOn ? (
            <Mic size={compact ? 14 : 18} color={theme.palette.success.main} />
          ) : (
            <MicOff size={compact ? 14 : 18} color={theme.palette.error.main} />
          )}
        </IconButton>
      </Box>

      {/* 발언 중 배지 */}
      {participant.isSpeaking && !compact && (
        <Box
          sx={{
            position: "absolute",
            top: 16,
            left: 16,
            px: 2,
            py: 1,
            bgcolor: alpha(theme.palette.primary.main, 0.95),
            borderRadius: "20px",
            display: "flex",
            alignItems: "center",
            gap: 1,
            backdropFilter: "blur(8px)",
          }}
        >
          <Box
            sx={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              bgcolor: "white",
              animation: "pulse 1.5s ease-in-out infinite",
              "@keyframes pulse": {
                "0%, 100%": { opacity: 1 },
                "50%": { opacity: 0.4 },
              },
            }}
          />
          <Typography
            sx={{
              fontSize: "13px",
              fontWeight: 600,
              color: "white",
            }}
          >
            발언 중
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default VideoPanel;
