/**
 * VAD 개발/테스트용 패널
 *
 * 음성 감지 임계값(threshold)과 holdTime을 실시간으로 조절할 수 있는 플로팅 패널입니다.
 * 개발/테스트 완료 후 제거하거나 비활성화할 수 있습니다.
 *
 * 사용법:
 * 1. MeetingRoomPage에서 DEV_MODE_VAD_PANEL = true 설정
 * 2. useAiTranscription의 getProcessor()로 AudioProcessor 인스턴스 전달
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Slider,
  IconButton,
  Paper,
  Stack,
  Collapse,
} from '@mui/material';
import { useTheme, alpha } from '@mui/material/styles';
import { Settings, X, ChevronDown, ChevronUp, Volume2 } from 'lucide-react';

const VadDevPanel = ({ getProcessor, enabled = true }) => {
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(true);
  const [isMinimized, setIsMinimized] = useState(false);
  const [threshold, setThreshold] = useState(30);
  const [holdTime, setHoldTime] = useState(300);
  const [currentVolume, setCurrentVolume] = useState(0);
  const [isCalibrating, setIsCalibrating] = useState(false);

  // 초기값 로드
  useEffect(() => {
    const processor = getProcessor?.();
    if (processor) {
      setThreshold(processor.getVadThreshold?.() ?? 30);
      setHoldTime(processor.getVadHoldTime?.() ?? 300);
    }
  }, [getProcessor]);

  // 볼륨 레벨 및 캘리브레이션 상태 실시간 모니터링
  useEffect(() => {
    if (!enabled || isMinimized) return;

    const interval = setInterval(() => {
      const processor = getProcessor?.();
      if (processor?.getVolumeLevel) {
        setCurrentVolume(processor.getVolumeLevel());
      }
      // 캘리브레이션 상태 확인
      if (processor?.isCalibrationInProgress) {
        const calibrating = processor.isCalibrationInProgress();
        setIsCalibrating(calibrating);
        // 캘리브레이션 완료 시 새 임계값 반영
        if (!calibrating && processor.getVadThreshold) {
          setThreshold(processor.getVadThreshold());
        }
      }
    }, 100);

    return () => clearInterval(interval);
  }, [getProcessor, enabled, isMinimized]);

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

  // 최소화된 상태 (닫혀있을 때)
  if (!isOpen) {
    return (
      <Box
        sx={{
          position: 'fixed',
          bottom: 100,
          right: 20,
          zIndex: 9999,
        }}
      >
        <IconButton
          onClick={() => setIsOpen(true)}
          sx={{
            bgcolor: alpha(theme.palette.warning.main, 0.9),
            color: 'white',
            '&:hover': {
              bgcolor: theme.palette.warning.main,
            },
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          }}
        >
          <Settings size={20} />
        </IconButton>
      </Box>
    );
  }

  return (
    <Paper
      elevation={8}
      sx={{
        position: 'fixed',
        bottom: 100,
        right: 20,
        width: 280,
        zIndex: 9999,
        bgcolor: alpha(theme.palette.background.paper, 0.95),
        backdropFilter: 'blur(10px)',
        border: `2px solid ${theme.palette.warning.main}`,
        borderRadius: '12px',
        overflow: 'hidden',
      }}
    >
      {/* 헤더 */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1,
          bgcolor: alpha(theme.palette.warning.main, 0.1),
          borderBottom: `1px solid ${alpha(theme.palette.warning.main, 0.3)}`,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1}>
          <Settings size={16} color={theme.palette.warning.main} />
          <Typography
            sx={{
              fontSize: '13px',
              fontWeight: 700,
              color: theme.palette.warning.main,
              textTransform: 'uppercase',
            }}
          >
            VAD Dev Panel
          </Typography>
        </Stack>
        <Stack direction="row" spacing={0.5}>
          <IconButton
            size="small"
            onClick={() => setIsMinimized(!isMinimized)}
            sx={{ color: theme.palette.text.secondary }}
          >
            {isMinimized ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </IconButton>
          <IconButton
            size="small"
            onClick={() => setIsOpen(false)}
            sx={{ color: theme.palette.text.secondary }}
          >
            <X size={16} />
          </IconButton>
        </Stack>
      </Box>

      <Collapse in={!isMinimized}>
        <Box sx={{ p: 2 }}>
          {/* AI 연결 대기 메시지 */}
          {!enabled && (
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
                마이크를 켜면 VAD가 활성화됩니다
              </Typography>
            </Box>
          )}

          {/* 캘리브레이션 진행 중 메시지 */}
          {enabled && isCalibrating && (
            <Box
              sx={{
                p: 1.5,
                mb: 2,
                borderRadius: '8px',
                bgcolor: alpha(theme.palette.success.main, 0.1),
                border: `1px solid ${alpha(theme.palette.success.main, 0.3)}`,
              }}
            >
              <Typography sx={{ fontSize: '12px', color: theme.palette.success.main, textAlign: 'center' }}>
                🎤 마이크 감도 자동 보정 중...
              </Typography>
            </Box>
          )}

          {/* 현재 볼륨 표시 */}
          <Box sx={{ mb: 2, opacity: enabled ? 1 : 0.5 }}>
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
          <Box sx={{ mb: 2, opacity: enabled ? 1 : 0.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography sx={{ fontSize: '12px', color: theme.palette.text.secondary }}>
                Threshold (임계값)
              </Typography>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: theme.palette.warning.main }}>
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
              disabled={!enabled}
              sx={{
                color: theme.palette.warning.main,
                '& .MuiSlider-thumb': {
                  width: 14,
                  height: 14,
                },
              }}
            />
            <Typography sx={{ fontSize: '10px', color: theme.palette.text.disabled }}>
              이 값 이상의 볼륨일 때 음성으로 감지 (낮을수록 민감)
            </Typography>
          </Box>

          {/* Hold Time 슬라이더 */}
          <Box sx={{ opacity: enabled ? 1 : 0.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography sx={{ fontSize: '12px', color: theme.palette.text.secondary }}>
                Hold Time (유지 시간)
              </Typography>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: theme.palette.warning.main }}>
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
              disabled={!enabled}
              sx={{
                color: theme.palette.warning.main,
                '& .MuiSlider-thumb': {
                  width: 14,
                  height: 14,
                },
              }}
            />
            <Typography sx={{ fontSize: '10px', color: theme.palette.text.disabled }}>
              음성 종료 후 이 시간 동안 계속 전송 (말 끊김 방지)
            </Typography>
          </Box>
        </Box>
      </Collapse>
    </Paper>
  );
};

export default VadDevPanel;
