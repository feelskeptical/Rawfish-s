import React, { useRef, useEffect } from "react";
import {
  Box,
  Stack,
  Typography,
  Chip,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { MonitorUp } from "lucide-react";
import ParticipantVideoCard from "./ParticipantVideoCard";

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
            <ParticipantVideoCard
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
          <ParticipantVideoCard
            key={participant.id}
            participant={participant}
          />
        ))}
      </Box>
    </Box>
  );
};

export default VideoPanel;
