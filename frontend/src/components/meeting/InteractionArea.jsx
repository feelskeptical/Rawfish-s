import React from "react";
import { Box, Stack, IconButton, Typography } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  Hand,
  Settings,
  PhoneOff,
  Clock,
  Link2,
} from "lucide-react";

// ActionButton을 외부로 이동하여 불필요한 리렌더링 방지
const ActionButton = ({
  icon,
  label,
  isActive,
  critical,
  onClick,
  theme,
  disabled,
}) => (
  <Stack
    alignItems="center"
    spacing={0.5}
    onClick={disabled ? undefined : onClick}
    sx={{
      flexShrink: 0,
      minWidth: 72,
      cursor: disabled ? "not-allowed" : "pointer",
      userSelect: "none",
      opacity: disabled ? 0.5 : 1,
    }}
  >
    <IconButton
      disabled={disabled}
      sx={{
        width: 56,
        height: 56,
        bgcolor: critical
          ? theme.palette.error.light
          : isActive
            ? alpha(theme.palette.primary.main, 0.15)
            : alpha(theme.palette.text.disabled, 0.1),
        border: critical
          ? `2px solid ${theme.palette.error.border}`
          : isActive
            ? `2px solid ${alpha(theme.palette.primary.main, 0.3)}`
            : `2px solid ${alpha(theme.palette.text.disabled, 0.2)}`,
        color: critical
          ? theme.palette.error.main
          : isActive
            ? theme.palette.primary.main
            : theme.palette.text.disabled,
        transition: "all 0.2s ease",
        pointerEvents: "none",
        "&:hover": {
          bgcolor: critical
            ? alpha(theme.palette.error.main, 0.25)
            : isActive
              ? alpha(theme.palette.primary.main, 0.25)
              : alpha(theme.palette.text.disabled, 0.2),
          transform: "translateY(-2px)",
        },
        "&:active": {
          transform: "translateY(0)",
        },
      }}
    >
      {icon}
    </IconButton>
    <Typography
      sx={{
        fontSize: "12px",
        fontWeight: 500,
        whiteSpace: "nowrap",
        color: critical
          ? theme.palette.error.main
          : isActive
            ? theme.palette.primary.main
            : theme.palette.text.disabled,
        pointerEvents: "none",
      }}
    >
      {label}
    </Typography>
  </Stack>
);

const InteractionArea = ({
  isMicOn,
  isCameraOn,
  isScreenSharing,
  isHandRaised = false,
  isHost = false,
  onMicToggle,
  onCameraToggle,
  onScreenShareToggle,
  onSpeakRequest,
  onLeave,
  onTimerClick,
  onInviteClick,
  onSettingsClick,
  micDisabled = false,
  cameraDisabled = false,
  micDisabledReason = "",
  cameraDisabledReason = "",
}) => {
  const theme = useTheme();

  return (
    <Box
      sx={{
        height: "100%",
        bgcolor: theme.palette.background.paper,
        borderTop: `1px solid ${theme.palette.border.primary}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: 4,
      }}
    >
      <Stack
        direction="row"
        spacing={3}
        alignItems="center"
        sx={{
          flexWrap: "nowrap",
          overflowX: "auto",
          overflowY: "hidden",
          width: "100%",
          justifyContent: "center",
          py: 1,
          "&::-webkit-scrollbar": {
            height: "6px",
          },
          "&::-webkit-scrollbar-track": {
            background: "transparent",
          },
          "&::-webkit-scrollbar-thumb": {
            background: theme.palette.border.primary,
            borderRadius: "3px",
          },
        }}
      >
        <ActionButton
          icon={isMicOn ? <Mic size={24} /> : <MicOff size={24} />}
          label={micDisabled ? micDisabledReason : (isMicOn ? "음소거" : "음소거 해제")}
          isActive={isMicOn}
          critical={!isMicOn && !micDisabled}
          onClick={onMicToggle}
          theme={theme}
          disabled={micDisabled}
        />

        <ActionButton
          icon={isCameraOn ? <Video size={24} /> : <VideoOff size={24} />}
          label={cameraDisabled ? cameraDisabledReason : (isCameraOn ? "비디오 끄기" : "비디오 켜기")}
          isActive={isCameraOn}
          critical={!isCameraOn && !cameraDisabled}
          onClick={onCameraToggle}
          theme={theme}
          disabled={cameraDisabled}
        />

        <ActionButton
          icon={<MonitorUp size={24} />}
          label={isScreenSharing ? "공유 중지" : "화면 공유"}
          isActive={isScreenSharing}
          onClick={onScreenShareToggle}
          theme={theme}
        />

        <ActionButton
          icon={<Hand size={24} />}
          label={isHandRaised ? "손 내리기" : "발언 요청"}
          isActive={isHandRaised}
          onClick={onSpeakRequest}
          theme={theme}
        />

        <Box
          sx={{
            width: "2px",
            height: "48px",
            bgcolor: theme.palette.border.primary,
            mx: 1,
            flexShrink: 0,
          }}
        />

        <ActionButton
          icon={<Clock size={24} />}
          label="타이머"
          isActive={false}
          onClick={onTimerClick}
          disabled={!isHost}
          theme={theme}
        />

        <ActionButton
          icon={<Link2 size={24} />}
          label="초대"
          isActive={false}
          onClick={onInviteClick}
          theme={theme}
        />

        <ActionButton
          icon={<Settings size={24} />}
          label="설정"
          isActive={false}
          onClick={onSettingsClick}
          theme={theme}
        />

        <Box
          sx={{
            width: "2px",
            height: "48px",
            bgcolor: theme.palette.border.primary,
            mx: 1,
            flexShrink: 0,
          }}
        />

        <Stack alignItems="center" spacing={0.5} sx={{ flexShrink: 0 }}>
          <IconButton
            onClick={onLeave}
            sx={{
              width: 56,
              height: 56,
              bgcolor: theme.palette.error.light,
              border: `2px solid ${theme.palette.error.border}`,
              color: theme.palette.error.main,
              transition: "all 0.2s ease",
              "&:hover": {
                bgcolor: alpha(theme.palette.error.main, 0.25),
                transform: "translateY(-2px)",
              },
              "&:active": {
                transform: "translateY(0)",
              },
            }}
          >
            <PhoneOff size={24} />
          </IconButton>
          <Typography
            sx={{
              fontSize: "12px",
              fontWeight: 600,
              color: theme.palette.error.main,
            }}
          >
            {isHost ? "회의 종료" : "나가기"}
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
};

export default InteractionArea;
