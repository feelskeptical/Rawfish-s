import React from "react";
import { Box, Stack, IconButton, Typography, useMediaQuery } from "@mui/material";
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
  compact = false,
  hideLabel = false,
  buttonSize = 56, // 버튼 크기 직접 지정 가능
}) => (
  <Stack
    alignItems="center"
    spacing={compact ? 0.25 : 0.5}
    onClick={disabled ? undefined : onClick}
    sx={{
      flexShrink: 0,
      minWidth: buttonSize < 50 ? 48 : buttonSize < 54 ? 56 : 72,
      cursor: disabled ? "not-allowed" : "pointer",
      userSelect: "none",
      opacity: disabled ? 0.5 : 1,
    }}
  >
    <IconButton
      disabled={disabled}
      sx={{
        width: buttonSize,
        height: buttonSize,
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
    {!hideLabel && (
      <Typography
        sx={{
          fontSize: compact ? "10px" : "12px",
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
    )}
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
  screenShareDisabled = false,
  micDisabledReason = "",
  cameraDisabledReason = "",
  screenShareDisabledReason = "",
  compact: compactProp = false, // 외부에서 강제로 컴팩트 모드 지정 가능
}) => {
  const theme = useTheme();

  // 반응형: 화면 크기에 따라 자동으로 컴팩트 모드 적용
  const isNarrow = useMediaQuery('(max-width: 900px)');  // 900px 이하: 간격/크기 축소
  const isVeryNarrow = useMediaQuery('(max-width: 700px)'); // 700px 이하: 라벨 숨김

  // 외부 prop 또는 화면 크기에 따라 컴팩트 결정
  const compact = compactProp || isVeryNarrow;
  const reduced = isNarrow && !compact; // 중간 크기: 크기만 줄이고 라벨은 유지

  // 버튼/간격 크기 결정
  const buttonSize = compact ? 44 : reduced ? 48 : 56;
  const iconSize = compact ? 20 : reduced ? 22 : 24;
  const spacing = compact ? 1 : reduced ? 1.5 : 3;

  return (
    <Box
      sx={{
        height: "100%",
        bgcolor: theme.palette.background.paper,
        borderTop: `1px solid ${theme.palette.border.primary}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: compact ? 1 : reduced ? 2 : 4,
      }}
    >
      <Stack
        direction="row"
        spacing={spacing}
        alignItems="center"
        sx={{
          flexWrap: "nowrap",
          overflowX: "auto",
          overflowY: "hidden",
          width: "100%",
          justifyContent: "center",
          py: 1,
          "&::-webkit-scrollbar": {
            height: compact ? "4px" : "6px",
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
          icon={isMicOn ? <Mic size={iconSize} /> : <MicOff size={iconSize} />}
          label={micDisabled ? micDisabledReason : (isMicOn ? "음소거" : "음소거 해제")}
          isActive={isMicOn}
          critical={!isMicOn && !micDisabled}
          onClick={onMicToggle}
          theme={theme}
          disabled={micDisabled}
          compact={compact || reduced}
          hideLabel={compact}
          buttonSize={buttonSize}
        />

        <ActionButton
          icon={isCameraOn ? <Video size={iconSize} /> : <VideoOff size={iconSize} />}
          label={cameraDisabled ? cameraDisabledReason : (isCameraOn ? "비디오 끄기" : "비디오 켜기")}
          isActive={isCameraOn}
          critical={!isCameraOn && !cameraDisabled}
          onClick={onCameraToggle}
          theme={theme}
          disabled={cameraDisabled}
          compact={compact || reduced}
          hideLabel={compact}
          buttonSize={buttonSize}
        />

        {/* 700px 이하에서는 화면 공유 숨김 */}
        {!compact && (
          <ActionButton
            icon={<MonitorUp size={iconSize} />}
            label={screenShareDisabled ? screenShareDisabledReason : (isScreenSharing ? "공유 중지" : "화면 공유")}
            isActive={isScreenSharing}
            onClick={onScreenShareToggle}
            theme={theme}
            disabled={screenShareDisabled}
            compact={reduced}
            buttonSize={buttonSize}
          />
        )}

        <ActionButton
          icon={<Hand size={iconSize} />}
          label={isHandRaised ? "손 내리기" : "발언 요청"}
          isActive={isHandRaised}
          onClick={onSpeakRequest}
          theme={theme}
          compact={compact || reduced}
          hideLabel={compact}
          buttonSize={buttonSize}
        />

        {/* 구분선 - 700px 이하에서 숨김 */}
        {!compact && (
          <Box
            sx={{
              width: "2px",
              height: reduced ? "40px" : "48px",
              bgcolor: theme.palette.border.primary,
              mx: reduced ? 0.5 : 1,
              flexShrink: 0,
            }}
          />
        )}

        {/* 타이머 - 700px 이하에서 숨김 */}
        {!compact && (
          <ActionButton
            icon={<Clock size={iconSize} />}
            label="타이머"
            isActive={false}
            onClick={onTimerClick}
            disabled={!isHost}
            theme={theme}
            compact={reduced}
            buttonSize={buttonSize}
          />
        )}

        <ActionButton
          icon={<Link2 size={iconSize} />}
          label="초대"
          isActive={false}
          onClick={onInviteClick}
          theme={theme}
          compact={compact || reduced}
          hideLabel={compact}
          buttonSize={buttonSize}
        />

        <ActionButton
          icon={<Settings size={iconSize} />}
          label="설정"
          isActive={false}
          onClick={onSettingsClick}
          theme={theme}
          compact={compact || reduced}
          hideLabel={compact}
          buttonSize={buttonSize}
        />

        {/* 구분선 - 700px 이하에서 숨김 */}
        {!compact && (
          <Box
            sx={{
              width: "2px",
              height: reduced ? "40px" : "48px",
              bgcolor: theme.palette.border.primary,
              mx: reduced ? 0.5 : 1,
              flexShrink: 0,
            }}
          />
        )}

        <Stack alignItems="center" spacing={compact ? 0.25 : 0.5} sx={{ flexShrink: 0 }}>
          <IconButton
            onClick={onLeave}
            sx={{
              width: buttonSize,
              height: buttonSize,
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
            <PhoneOff size={iconSize} />
          </IconButton>
          {!compact && (
            <Typography
              sx={{
                fontSize: reduced ? "11px" : "12px",
                fontWeight: 600,
                color: theme.palette.error.main,
              }}
            >
              {isHost ? "회의 종료" : "나가기"}
            </Typography>
          )}
        </Stack>
      </Stack>
    </Box>
  );
};

export default InteractionArea;
