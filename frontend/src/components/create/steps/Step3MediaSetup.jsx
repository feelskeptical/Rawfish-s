import React from "react";
import {
  Box,
  Typography,
  TextField,
  IconButton,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  LinearProgress,
  Button,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { Video, VideoOff, Mic, MicOff } from "lucide-react";
import { useMediaSetup } from "../../../hooks/useMediaSetup";

const Step3MediaSetup = ({
  nickname,
  onNicknameChange,
  errors,
  onMediaChange,
  onLoadingChange,
  onMediaStatusChange,
}) => {
  const theme = useTheme();
  const {
    videoRef,
    videoEnabled,
    audioEnabled,
    devices,
    selectedDevices,
    loading,
    error: mediaError,
    audioLevel,
    permissionDenied,
    hasVideoDevices,
    hasAudioDevices,
    hasVideoInput,
    hasAudioInput,
    hasAnyDevices,
    canUseMedia,
    toggleVideo,
    toggleAudio,
    handleDeviceChange,
    initializeMedia,
  } = useMediaSetup();

  const controlsDisabled = permissionDenied || !hasAnyDevices;

  React.useEffect(() => {
    if (onMediaChange) {
      onMediaChange(videoEnabled, audioEnabled, selectedDevices);
    }
  }, [videoEnabled, audioEnabled, selectedDevices, onMediaChange]);

  React.useEffect(() => {
    if (onLoadingChange) {
      onLoadingChange(loading);
    }
  }, [loading, onLoadingChange]);

  React.useEffect(() => {
    if (onMediaStatusChange) {
      onMediaStatusChange({
        permissionDenied,
        hasAnyDevices,
        canUseMedia,
        loading,
      });
    }
  }, [
    permissionDenied,
    hasAnyDevices,
    canUseMedia,
    loading,
    onMediaStatusChange,
  ]);

  if (loading) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <Typography>미디어 장치를 설정하는 중...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <Box>
        <Typography
          variant="h4"
          sx={{
            mb: 1.5,
            fontWeight: 700,
            fontSize: { xs: "1.75rem", sm: "2.25rem" },
            color: theme.palette.text.primary,
          }}
        >
          회의 참가 설정
        </Typography>
        <Typography
          variant="body1"
          sx={{ color: theme.palette.text.secondary, fontSize: "1.05rem" }}
        >
          닉네임과 미디어 장치를 설정해주세요.
        </Typography>
      </Box>
      <TextField
        fullWidth
        label="닉네임"
        name="nickname"
        value={nickname}
        onChange={onNicknameChange}
        placeholder="회의에서 표시할 이름을 입력하세요"
        required
        error={!!errors.nickname}
        helperText={errors.nickname || "다른 참가자에게 표시될 이름입니다"}
        sx={{
          "& .MuiOutlinedInput-root": {
            bgcolor: theme.palette.background.elevated,
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: theme.palette.primary.light,
            },
          },
        }}
      />
      {mediaError && (
        <Box
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: alpha(theme.palette.error.main, 0.1),
            border: `1px solid ${theme.palette.error.border}`,
            display: "flex",
            flexDirection: "column",
            gap: 1.5,
          }}
        >
          <Typography
            sx={{ color: theme.palette.error.main, fontSize: "0.875rem" }}
          >
            {mediaError}
          </Typography>
          {controlsDisabled && (
            <Box>
              <Button variant="outlined" onClick={initializeMedia}>
                다시 시도
              </Button>
            </Box>
          )}
        </Box>
      )}
      {canUseMedia ? (
        <Box>
          <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
            <Video
              size={18}
              style={{ verticalAlign: "middle", marginRight: 8 }}
            />
            비디오 미리보기
          </Typography>

          <Box
            sx={{
              position: "relative",
              aspectRatio: "16/9",
              borderRadius: 2,
              overflow: "hidden",
              bgcolor: theme.palette.background.elevated,
              mb: 2,
            }}
          >
            {videoEnabled ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: "scaleX(-1)",
                }}
              />
            ) : (
              <Box
                sx={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                }}
              >
                <VideoOff size={48} color={theme.palette.text.disabled} />
                <Typography sx={{ color: theme.palette.text.secondary }}>
                  카메라가 꺼져 있습니다
                </Typography>
              </Box>
            )}
          </Box>

          <Box sx={{ display: "flex", gap: 2, mb: 2 }}>
            <IconButton
              onClick={toggleVideo}
              disabled={controlsDisabled || !hasVideoInput}
              sx={{
                bgcolor: videoEnabled
                  ? alpha(theme.palette.primary.main, 0.1)
                  : alpha(theme.palette.error.main, 0.1),
                color: videoEnabled
                  ? theme.palette.primary.main
                  : theme.palette.error.main,
                "&:hover": {
                  bgcolor: videoEnabled
                    ? alpha(theme.palette.primary.main, 0.2)
                    : alpha(theme.palette.error.main, 0.2),
                },
              }}
            >
              {videoEnabled ? <Video size={20} /> : <VideoOff size={20} />}
            </IconButton>
            <IconButton
              onClick={toggleAudio}
              disabled={controlsDisabled || !hasAudioInput}
              sx={{
                bgcolor: audioEnabled
                  ? alpha(theme.palette.primary.main, 0.1)
                  : alpha(theme.palette.error.main, 0.1),
                color: audioEnabled
                  ? theme.palette.primary.main
                  : theme.palette.error.main,
                "&:hover": {
                  bgcolor: audioEnabled
                    ? alpha(theme.palette.primary.main, 0.2)
                    : alpha(theme.palette.error.main, 0.2),
                },
              }}
            >
              {audioEnabled ? <Mic size={20} /> : <MicOff size={20} />}
            </IconButton>
          </Box>

          {hasVideoDevices ? (
            <FormControl
              fullWidth
              sx={{ mb: 2 }}
              disabled={controlsDisabled || !hasVideoDevices}
            >
              <InputLabel>카메라 선택</InputLabel>
              <Select
                value={selectedDevices.video}
                onChange={(e) => handleDeviceChange("video", e.target.value)}
                label="카메라 선택"
                MenuProps={{ disableScrollLock: true }}
              >
                {devices.video.map((device) => (
                  <MenuItem key={device.deviceId} value={device.deviceId}>
                    {device.label || `카메라 ${device.deviceId.slice(0, 8)}`}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          ) : (
            <Typography
              variant="body2"
              sx={{ mb: 2, color: theme.palette.text.secondary }}
            >
              사용 가능한 카메라가 없습니다.
            </Typography>
          )}

          {hasAudioDevices ? (
            <FormControl
              fullWidth
              sx={{ mb: 2 }}
              disabled={controlsDisabled || !hasAudioDevices}
            >
              <InputLabel>마이크 선택</InputLabel>
              <Select
                value={selectedDevices.audio}
                onChange={(e) => handleDeviceChange("audio", e.target.value)}
                label="마이크 선택"
                MenuProps={{ disableScrollLock: true }}
              >
                {devices.audio.map((device) => (
                  <MenuItem key={device.deviceId} value={device.deviceId}>
                    {device.label || `마이크 ${device.deviceId.slice(0, 8)}`}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          ) : (
            <Typography
              variant="body2"
              sx={{ mb: 2, color: theme.palette.text.secondary }}
            >
              사용 가능한 마이크가 없습니다.
            </Typography>
          )}

          <Box>
            <Typography
              variant="body2"
              sx={{ mb: 1, color: theme.palette.text.secondary }}
            >
              마이크 볼륨 테스트
            </Typography>
            <LinearProgress
              variant="determinate"
              value={audioLevel}
              sx={{
                height: 8,
                borderRadius: 1,
                bgcolor: alpha(theme.palette.success.main, 0.1),
                "& .MuiLinearProgress-bar": {
                  bgcolor: theme.palette.success.main,
                },
              }}
            />
          </Box>
        </Box>
      ) : null}
    </Box>
  );
};

export default Step3MediaSetup;
