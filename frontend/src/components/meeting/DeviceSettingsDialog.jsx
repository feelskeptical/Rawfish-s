import React, { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  Box,
  Stack,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  IconButton,
  Divider,
  Button,
  Switch,
  Tabs,
  Tab,
  Slider,
} from '@mui/material';
import { useTheme, alpha } from '@mui/material/styles';
import { X, Mic, Video, Sparkles, FlipHorizontal, Image, Upload, XCircle, RefreshCw, Volume2 } from 'lucide-react';

// Preset background images
const PRESET_BACKGROUNDS = [
  { id: 'bg1', url: '/backgrounds/image1.jpg', label: '배경 1' },
  { id: 'bg2', url: '/backgrounds/image2.webp', label: '배경 2' },
  { id: 'bg3', url: '/backgrounds/image3.png', label: '배경 3' },
];

const DeviceSettingsDialog = ({
  open,
  onClose,
  videoDevices = [],
  audioDevices = [],
  selectedVideoDeviceId,
  selectedAudioDeviceId,
  onVideoDeviceChange,
  onAudioDeviceChange,
  // Video effects
  blurEnabled = false,
  mirrorEnabled = true,
  onBlurChange,
  onMirrorChange,
  blurSupported = true,
  // Virtual background
  virtualBackground = null,
  onVirtualBackgroundChange,
  // Mic calibration & VAD
  onRecalibrate,
  isCalibrating = false,
  currentVadThreshold,
  getProcessor,
  isVadEnabled = false,
}) => {
  const theme = useTheme();
  const fileInputRef = React.useRef(null);

  // Tab state
  const [activeTab, setActiveTab] = useState(0);

  // Video settings local state
  const [localVideoDevice, setLocalVideoDevice] = useState(selectedVideoDeviceId || '');
  const [localBlur, setLocalBlur] = useState(blurEnabled);
  const [localMirror, setLocalMirror] = useState(mirrorEnabled);
  const [localVirtualBg, setLocalVirtualBg] = useState(virtualBackground);
  const [customBgPreview, setCustomBgPreview] = useState(null);

  // Audio settings local state
  const [localAudioDevice, setLocalAudioDevice] = useState(selectedAudioDeviceId || '');

  // VAD settings state
  const [threshold, setThreshold] = useState(30);
  const [holdTime, setHoldTime] = useState(300);
  const [currentVolume, setCurrentVolume] = useState(0);

  // Sync with props
  useEffect(() => {
    setLocalVideoDevice(selectedVideoDeviceId || '');
    setLocalAudioDevice(selectedAudioDeviceId || '');
    setLocalBlur(blurEnabled);
    setLocalMirror(mirrorEnabled);
    setLocalVirtualBg(virtualBackground);
  }, [selectedVideoDeviceId, selectedAudioDeviceId, blurEnabled, mirrorEnabled, virtualBackground]);

  // Load initial VAD values
  useEffect(() => {
    const processor = getProcessor?.();
    if (processor) {
      setThreshold(processor.getVadThreshold?.() ?? 30);
      setHoldTime(processor.getVadHoldTime?.() ?? 300);
    }
  }, [getProcessor, open]);

  // Real-time volume monitoring (only when dialog is open and on audio tab)
  useEffect(() => {
    if (!open || activeTab !== 1 || !isVadEnabled) return;

    const interval = setInterval(() => {
      const processor = getProcessor?.();
      if (processor?.getVolumeLevel) {
        setCurrentVolume(processor.getVolumeLevel());
      }
      // Sync threshold if calibration completed
      if (processor?.getVadThreshold) {
        setThreshold(processor.getVadThreshold());
      }
    }, 100);

    return () => clearInterval(interval);
  }, [getProcessor, open, activeTab, isVadEnabled]);

  const handleThresholdChange = useCallback((_, value) => {
    setThreshold(value);
    const processor = getProcessor?.();
    if (processor?.setVadThreshold) {
      processor.setVadThreshold(value);
    }
  }, [getProcessor]);

  const handleHoldTimeChange = useCallback((_, value) => {
    setHoldTime(value);
    const processor = getProcessor?.();
    if (processor?.setVadHoldTime) {
      processor.setVadHoldTime(value);
    }
  }, [getProcessor]);

  const handleFileUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('이미지 파일만 업로드할 수 있습니다.');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setCustomBgPreview(objectUrl);
    setLocalVirtualBg(objectUrl);
    setLocalBlur(false);
  };

  const handlePresetSelect = (url) => {
    if (localVirtualBg === url) {
      setLocalVirtualBg(null);
    } else {
      setLocalVirtualBg(url);
      setLocalBlur(false);
    }
  };

  const handleClearVirtualBg = () => {
    setLocalVirtualBg(null);
    setCustomBgPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleApply = async () => {
    // Video device
    if (localVideoDevice && localVideoDevice !== selectedVideoDeviceId) {
      onVideoDeviceChange(localVideoDevice);
    }
    // Audio device
    if (localAudioDevice && localAudioDevice !== selectedAudioDeviceId) {
      onAudioDeviceChange(localAudioDevice);
    }

    // Handle virtual background and blur changes
    const vbChanged = localVirtualBg !== virtualBackground;
    const blurChanged = localBlur !== blurEnabled;

    if (vbChanged && onVirtualBackgroundChange) {
      if (localVirtualBg) {
        await onVirtualBackgroundChange(localVirtualBg);
      } else {
        await onVirtualBackgroundChange(null);
        if (localBlur && onBlurChange) {
          await onBlurChange(true);
        }
      }
    } else if (blurChanged && onBlurChange && !localVirtualBg) {
      await onBlurChange(localBlur);
    }

    if (localMirror !== mirrorEnabled && onMirrorChange) {
      onMirrorChange(localMirror);
    }
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          bgcolor: theme.palette.background.paper,
          borderRadius: '16px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
          minHeight: 500,
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          pb: 1,
        }}
      >
        <Typography sx={{ fontSize: '20px', fontWeight: 700 }}>
          디바이스 설정
        </Typography>
        <IconButton onClick={onClose} size="small">
          <X size={20} />
        </IconButton>
      </DialogTitle>

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}>
        <Tabs
          value={activeTab}
          onChange={(_, newValue) => setActiveTab(newValue)}
          sx={{
            '& .MuiTab-root': {
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '14px',
            },
          }}
        >
          <Tab
            icon={<Video size={18} />}
            iconPosition="start"
            label="비디오"
          />
          <Tab
            icon={<Mic size={18} />}
            iconPosition="start"
            label="마이크"
          />
        </Tabs>
      </Box>

      <DialogContent sx={{ pt: 3 }}>
        {/* 비디오 탭 */}
        {activeTab === 0 && (
          <Stack spacing={3}>
            {/* 카메라 설정 */}
            <Box>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
                <Video size={20} color={theme.palette.primary.main} />
                <Typography sx={{ fontSize: '16px', fontWeight: 600 }}>
                  카메라
                </Typography>
              </Stack>
              <FormControl fullWidth>
                <InputLabel>카메라 선택</InputLabel>
                <Select
                  value={localVideoDevice}
                  label="카메라 선택"
                  onChange={(e) => setLocalVideoDevice(e.target.value)}
                  sx={{
                    bgcolor: theme.palette.background.default,
                    '& .MuiOutlinedInput-notchedOutline': {
                      borderColor: theme.palette.divider,
                    },
                  }}
                >
                  {videoDevices.length === 0 ? (
                    <MenuItem value="" disabled>
                      사용 가능한 카메라가 없습니다
                    </MenuItem>
                  ) : (
                    videoDevices.map((device) => (
                      <MenuItem key={device.deviceId} value={device.deviceId}>
                        {device.label || `카메라 ${device.deviceId.slice(0, 8)}`}
                      </MenuItem>
                    ))
                  )}
                </Select>
              </FormControl>
            </Box>

            {/* 비디오 효과 설정 */}
            <Box>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
                <Sparkles size={20} color={theme.palette.primary.main} />
                <Typography sx={{ fontSize: '16px', fontWeight: 600 }}>
                  비디오 효과
                </Typography>
              </Stack>
              <Stack spacing={1}>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    p: 1.5,
                    borderRadius: '8px',
                    bgcolor: alpha(theme.palette.primary.main, localBlur ? 0.1 : 0.05),
                    border: `1px solid ${localBlur ? theme.palette.primary.main : theme.palette.divider}`,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Stack direction="row" alignItems="center" spacing={1.5}>
                    <Sparkles size={18} color={localBlur ? theme.palette.primary.main : theme.palette.text.secondary} />
                    <Box>
                      <Typography sx={{ fontSize: '14px', fontWeight: 500 }}>
                        배경 흐림
                      </Typography>
                      <Typography sx={{ fontSize: '12px', color: theme.palette.text.secondary }}>
                        {blurSupported ? '배경을 흐리게 처리합니다' : '이 브라우저에서는 지원되지 않습니다'}
                      </Typography>
                    </Box>
                  </Stack>
                  <Switch
                    checked={localBlur}
                    onChange={(e) => setLocalBlur(e.target.checked)}
                    disabled={!blurSupported}
                    color="primary"
                  />
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    p: 1.5,
                    borderRadius: '8px',
                    bgcolor: alpha(theme.palette.primary.main, localMirror ? 0.1 : 0.05),
                    border: `1px solid ${localMirror ? theme.palette.primary.main : theme.palette.divider}`,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Stack direction="row" alignItems="center" spacing={1.5}>
                    <FlipHorizontal size={18} color={localMirror ? theme.palette.primary.main : theme.palette.text.secondary} />
                    <Box>
                      <Typography sx={{ fontSize: '14px', fontWeight: 500 }}>
                        거울 모드
                      </Typography>
                      <Typography sx={{ fontSize: '12px', color: theme.palette.text.secondary }}>
                        내 화면을 좌우 반전합니다
                      </Typography>
                    </Box>
                  </Stack>
                  <Switch
                    checked={localMirror}
                    onChange={(e) => setLocalMirror(e.target.checked)}
                    color="primary"
                  />
                </Box>
              </Stack>
            </Box>

            {/* 가상 배경 설정 */}
            <Box>
              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Image size={20} color={theme.palette.primary.main} />
                  <Typography sx={{ fontSize: '16px', fontWeight: 600 }}>
                    가상 배경
                  </Typography>
                </Stack>
                {localVirtualBg && (
                  <IconButton
                    size="small"
                    onClick={handleClearVirtualBg}
                    sx={{ color: theme.palette.text.secondary }}
                  >
                    <XCircle size={18} />
                  </IconButton>
                )}
              </Stack>

              {/* Preset backgrounds */}
              <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: '13px', color: theme.palette.text.secondary, mb: 1 }}>
                  프리셋 배경
                </Typography>
                <Stack direction="row" spacing={1}>
                  {PRESET_BACKGROUNDS.map((bg) => (
                    <Box
                      key={bg.id}
                      onClick={() => handlePresetSelect(bg.url)}
                      sx={{
                        width: 80,
                        height: 50,
                        borderRadius: '8px',
                        overflow: 'hidden',
                        cursor: 'pointer',
                        border: localVirtualBg === bg.url
                          ? `2px solid ${theme.palette.primary.main}`
                          : `2px solid ${theme.palette.divider}`,
                        transition: 'all 0.2s ease',
                        '&:hover': {
                          borderColor: theme.palette.primary.light,
                          transform: 'scale(1.02)',
                        },
                      }}
                    >
                      <img
                        src={bg.url}
                        alt={bg.label}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    </Box>
                  ))}
                </Stack>
              </Box>

              {/* Custom upload */}
              <Box>
                <Typography sx={{ fontSize: '13px', color: theme.palette.text.secondary, mb: 1 }}>
                  내 이미지 업로드
                </Typography>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                />
                <Stack direction="row" spacing={1} alignItems="center">
                  <Button
                    variant="outlined"
                    startIcon={<Upload size={16} />}
                    onClick={() => fileInputRef.current?.click()}
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      fontSize: '13px',
                    }}
                  >
                    이미지 선택
                  </Button>
                  {customBgPreview && (
                    <Box
                      sx={{
                        width: 50,
                        height: 32,
                        borderRadius: '6px',
                        overflow: 'hidden',
                        border: localVirtualBg === customBgPreview
                          ? `2px solid ${theme.palette.primary.main}`
                          : `2px solid ${theme.palette.divider}`,
                      }}
                    >
                      <img
                        src={customBgPreview}
                        alt="Custom background"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    </Box>
                  )}
                </Stack>
              </Box>

              {localVirtualBg && (
                <Typography sx={{ fontSize: '12px', color: theme.palette.warning.main, mt: 1 }}>
                  * 가상 배경 사용 시 배경 흐림은 자동으로 해제됩니다
                </Typography>
              )}
            </Box>
          </Stack>
        )}

        {/* 마이크 탭 */}
        {activeTab === 1 && (
          <Stack spacing={3}>
            {/* 마이크 설정 */}
            <Box>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
                <Mic size={20} color={theme.palette.primary.main} />
                <Typography sx={{ fontSize: '16px', fontWeight: 600 }}>
                  마이크
                </Typography>
              </Stack>
              <FormControl fullWidth>
                <InputLabel>마이크 선택</InputLabel>
                <Select
                  value={localAudioDevice}
                  label="마이크 선택"
                  onChange={(e) => setLocalAudioDevice(e.target.value)}
                  sx={{
                    bgcolor: theme.palette.background.default,
                    '& .MuiOutlinedInput-notchedOutline': {
                      borderColor: theme.palette.divider,
                    },
                  }}
                >
                  {audioDevices.length === 0 ? (
                    <MenuItem value="" disabled>
                      사용 가능한 마이크가 없습니다
                    </MenuItem>
                  ) : (
                    audioDevices.map((device) => (
                      <MenuItem key={device.deviceId} value={device.deviceId}>
                        {device.label || `마이크 ${device.deviceId.slice(0, 8)}`}
                      </MenuItem>
                    ))
                  )}
                </Select>
              </FormControl>
            </Box>

            {/* 마이크 감도 보정 */}
            {onRecalibrate && (
              <Box>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
                  <RefreshCw size={20} color={theme.palette.primary.main} />
                  <Typography sx={{ fontSize: '16px', fontWeight: 600 }}>
                    감도 보정
                  </Typography>
                </Stack>
                <Box
                  sx={{
                    p: 2,
                    borderRadius: '8px',
                    bgcolor: alpha(theme.palette.primary.main, 0.05),
                    border: `1px solid ${theme.palette.divider}`,
                  }}
                >
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Box>
                      <Typography sx={{ fontSize: '14px', fontWeight: 500 }}>
                        마이크 감도 자동 보정
                      </Typography>
                      <Typography sx={{ fontSize: '12px', color: theme.palette.text.secondary }}>
                        {isCalibrating
                          ? '보정 중... 조용히 기다려주세요'
                          : '배경 소음에 맞춰 감도를 조정합니다'
                        }
                      </Typography>
                    </Box>
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<RefreshCw size={16} className={isCalibrating ? 'spin' : ''} />}
                      onClick={onRecalibrate}
                      disabled={isCalibrating}
                      sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontSize: '13px',
                        '& .spin': {
                          animation: 'spin 1s linear infinite',
                        },
                        '@keyframes spin': {
                          '0%': { transform: 'rotate(0deg)' },
                          '100%': { transform: 'rotate(360deg)' },
                        },
                      }}
                    >
                      {isCalibrating ? '보정 중' : '재보정'}
                    </Button>
                  </Stack>
                </Box>
              </Box>
            )}

            {/* VAD 설정 */}
            <Box>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
                <Volume2 size={20} color={theme.palette.primary.main} />
                <Typography sx={{ fontSize: '16px', fontWeight: 600 }}>
                  음성 감지 설정
                </Typography>
              </Stack>

              {/* 마이크 대기 메시지 */}
              {!isVadEnabled && (
                <Box
                  sx={{
                    p: 1.5,
                    mb: 2,
                    borderRadius: '8px',
                    bgcolor: alpha(theme.palette.info.main, 0.1),
                    border: `1px solid ${alpha(theme.palette.info.main, 0.3)}`,
                  }}
                >
                  <Typography sx={{ fontSize: '12px', color: theme.palette.info.main, textAlign: 'center' }}>
                    마이크를 켜면 음성 감지가 활성화됩니다
                  </Typography>
                </Box>
              )}

              {/* 현재 볼륨 표시 */}
              <Box sx={{ mb: 2, opacity: isVadEnabled ? 1 : 0.5 }}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                  <Volume2 size={14} color={theme.palette.text.secondary} />
                  <Typography sx={{ fontSize: '12px', color: theme.palette.text.secondary }}>
                    현재 볼륨
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: '14px',
                      fontWeight: 700,
                      color: currentVolume >= threshold
                        ? theme.palette.success.main
                        : theme.palette.text.primary,
                      ml: 'auto',
                    }}
                  >
                    {currentVolume}
                  </Typography>
                </Stack>
                <Box
                  sx={{
                    height: 8,
                    borderRadius: '4px',
                    bgcolor: alpha(theme.palette.divider, 0.3),
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  {/* Threshold 표시 라인 */}
                  <Box
                    sx={{
                      position: 'absolute',
                      left: `${threshold}%`,
                      top: 0,
                      bottom: 0,
                      width: 2,
                      bgcolor: theme.palette.warning.main,
                      zIndex: 2,
                    }}
                  />
                  {/* 볼륨 바 */}
                  <Box
                    sx={{
                      height: '100%',
                      width: `${currentVolume}%`,
                      bgcolor: currentVolume >= threshold
                        ? theme.palette.success.main
                        : theme.palette.primary.main,
                      transition: 'width 0.1s ease',
                    }}
                  />
                </Box>
              </Box>

              {/* Threshold 슬라이더 */}
              <Box sx={{ mb: 2, opacity: isVadEnabled ? 1 : 0.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography sx={{ fontSize: '13px', color: theme.palette.text.secondary }}>
                    감지 임계값
                  </Typography>
                  <Typography sx={{ fontSize: '13px', fontWeight: 600, color: theme.palette.primary.main }}>
                    {threshold}
                  </Typography>
                </Stack>
                <Slider
                  value={threshold}
                  onChange={handleThresholdChange}
                  min={0}
                  max={100}
                  step={1}
                  size="small"
                  disabled={!isVadEnabled}
                  sx={{
                    '& .MuiSlider-thumb': {
                      width: 14,
                      height: 14,
                    },
                  }}
                />
                <Typography sx={{ fontSize: '11px', color: theme.palette.text.disabled }}>
                  이 값 이상의 볼륨일 때 음성으로 감지됩니다 (낮을수록 민감)
                </Typography>
              </Box>

              {/* Hold Time 슬라이더 */}
              <Box sx={{ opacity: isVadEnabled ? 1 : 0.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography sx={{ fontSize: '13px', color: theme.palette.text.secondary }}>
                    유지 시간
                  </Typography>
                  <Typography sx={{ fontSize: '13px', fontWeight: 600, color: theme.palette.primary.main }}>
                    {holdTime}ms
                  </Typography>
                </Stack>
                <Slider
                  value={holdTime}
                  onChange={handleHoldTimeChange}
                  min={0}
                  max={1000}
                  step={50}
                  size="small"
                  disabled={!isVadEnabled}
                  sx={{
                    '& .MuiSlider-thumb': {
                      width: 14,
                      height: 14,
                    },
                  }}
                />
                <Typography sx={{ fontSize: '11px', color: theme.palette.text.disabled }}>
                  음성 종료 후 이 시간 동안 계속 전송됩니다 (말 끊김 방지)
                </Typography>
              </Box>
            </Box>
          </Stack>
        )}

        {/* 버튼 */}
        <Stack direction="row" spacing={2} sx={{ pt: 3 }}>
          <Button
            variant="outlined"
            fullWidth
            onClick={onClose}
            sx={{
              py: 1.5,
              borderRadius: '12px',
              textTransform: 'none',
              fontSize: '15px',
              fontWeight: 600,
            }}
          >
            취소
          </Button>
          <Button
            variant="contained"
            fullWidth
            onClick={handleApply}
            sx={{
              py: 1.5,
              borderRadius: '12px',
              textTransform: 'none',
              fontSize: '15px',
              fontWeight: 600,
              bgcolor: theme.palette.primary.main,
              '&:hover': {
                bgcolor: theme.palette.primary.dark,
              },
            }}
          >
            적용
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default DeviceSettingsDialog;
