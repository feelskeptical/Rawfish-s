import React, { useEffect, useState } from 'react';
import { Box, Typography, IconButton, Slide, Tooltip } from '@mui/material';
import { useTheme, alpha } from '@mui/material/styles';
import { X, Minus, RotateCcw, Timer as TimerIcon } from 'lucide-react';

const FloatingTimer = ({
  seconds,
  totalSeconds,
  onMinimize,
  onClose,
  onExpand, // 자동 펼침을 위해 필요
  visible,
  isMinimized, // 현재 최소화 상태인지 확인
  canClose = true,
  autoExpandOnEnd = true
}) => {
  const theme = useTheme();
  const [status, setStatus] = useState('normal'); // 'normal' | 'warning' | 'ended'

  useEffect(() => {
    if (seconds === 0 && totalSeconds > 0) {
      setStatus('ended');
      // 시간이 종료되면 자동으로 펼침
      if (autoExpandOnEnd && isMinimized && onExpand) {
        onExpand();
      }
    } else if (seconds > 0 && seconds <= 60) {
      setStatus('warning');
    } else {
      setStatus('normal');
    }
  }, [seconds, totalSeconds, isMinimized, onExpand]);

  // 진행률 계산
  const progress = totalSeconds > 0 ? ((totalSeconds - seconds) / totalSeconds) * 100 : 0;
  const circleCircumference = 2 * Math.PI * 18;
  const strokeDashoffset = circleCircumference - (progress / 100) * circleCircumference;

  const formatTime = (totalSec) => {
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  const getConfig = () => {
    switch (status) {
      case 'warning':
        return { color: theme.palette.warning.main, glow: alpha(theme.palette.warning.main, 0.3) };
      case 'ended':
        return { color: theme.palette.error.main, glow: alpha(theme.palette.error.main, 0.4) };
      default:
        return { color: theme.palette.primary.main, glow: alpha(theme.palette.primary.main, 0.3) };
    }
  };

  const config = getConfig();

  // 최소화 상태일 때는 렌더링하지 않음 (ViewingArea에서 처리)
  if (isMinimized) return null;

  return (
    <Slide direction="down" in={visible} mountOnEnter unmountOnExit>
      <Box
        sx={{
          position: 'fixed',
          top: 88,
          left: 0,
          right: 0,
          display: 'flex',
          justifyContent: 'center',
          zIndex: 1400,
          pointerEvents: 'none',
        }}
      >
        <Box
          sx={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 2.5,
            bgcolor: 'rgba(15, 20, 25, 0.9)',
            backdropFilter: 'blur(16px)',
            border: `1px solid ${status === 'ended' ? config.color : 'rgba(255, 255, 255, 0.1)'}`,
            boxShadow: status === 'ended' 
              ? `0 0 20px ${config.glow}` 
              : '0 8px 32px rgba(0, 0, 0, 0.4)',
            borderRadius: '9999px',
            pl: 0.75,
            pr: 1.5,
            py: 0.75,
            transition: 'all 0.3s ease',
            minWidth: '220px',
          }}
        >
          {/* Circular Progress (Left) */}
          <Box sx={{ position: 'relative', width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="100%" height="100%" viewBox="0 0 44 44" style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255, 255, 255, 0.1)" strokeWidth="3" />
              <circle
                cx="22" cy="22" r="18"
                fill="none"
                stroke={config.color}
                strokeWidth="3"
                strokeDasharray={`${circleCircumference} ${circleCircumference}`}
                strokeDashoffset={-strokeDashoffset}
                strokeLinecap="round"
                style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s' }}
              />
            </svg>
            <Box sx={{ position: 'absolute', color: config.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {status === 'ended' ? <RotateCcw size={18} /> : <TimerIcon size={18} />}
            </Box>
          </Box>

          {/* Timer Text (Center) */}
          <Typography
            sx={{
              fontSize: '32px',
              fontWeight: 700,
              fontFamily: 'monospace',
              color: 'white',
              lineHeight: 1,
              letterSpacing: '1px',
              fontVariantNumeric: 'tabular-nums',
              textShadow: status === 'ended' ? `0 0 10px ${config.color}` : 'none',
              transition: 'all 0.3s',
            }}
          >
            {formatTime(seconds)}
          </Typography>

          {/* Controls (Right) */}
          <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
            <Tooltip title="숨기기">
              <IconButton
                size="small"
                onClick={onMinimize}
                sx={{
                  color: theme.palette.text.disabled,
                  '&:hover': { color: 'white', bgcolor: 'rgba(255,255,255,0.1)' },
                  width: 32,
                  height: 32,
                }}
              >
                <Minus size={18} />
              </IconButton>
            </Tooltip>

            {canClose && (
              <Tooltip title={status === 'ended' ? "타이머 종료" : "타이머 취소"}>
                <IconButton
                  size="small"
                  onClick={onClose}
                  sx={{
                    color: theme.palette.text.disabled,
                    '&:hover': { color: theme.palette.error.main, bgcolor: alpha(theme.palette.error.main, 0.15) },
                    width: 32,
                    height: 32,
                  }}
                >
                  <X size={18} />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        </Box>
      </Box>
    </Slide>
  );
};

export default FloatingTimer;
