import React from 'react';
import { Box, Stack, Typography, Chip, IconButton } from '@mui/material';
import { Clock, Users, Info } from 'lucide-react';

const ViewingArea = ({
  currentAgenda,
  focusStatus, // 'focus' | 'caution' | 'off-track'
  timer,
  totalTime,
  participantCount,
  onInfoClick,
  dockedTimerVisible,
  dockedTime,
  dockedTimerStatus = 'normal', // 'normal' | 'warning' | 'ended'
  onUndock,
}) => {
  const getDockedStyle = () => {
    switch (dockedTimerStatus) {
      case 'warning':
        return {
          bgcolor: 'rgba(245, 158, 11, 0.15)',
          border: '1px solid rgba(245, 158, 11, 0.5)',
          color: '#f59e0b',
        };
      case 'ended':
        return {
          bgcolor: 'rgba(239, 68, 68, 0.15)',
          border: '1px solid rgba(239, 68, 68, 0.5)',
          color: '#ef4444',
          animation: 'pulse-docked 2s infinite',
        };
      default:
        return {
          bgcolor: 'rgba(20, 184, 166, 0.15)',
          border: '1px solid rgba(20, 184, 166, 0.5)',
          color: '#14b8a6',
        };
    }
  };

  const dockedStyle = getDockedStyle();

  const getFocusConfig = (status) => {
    switch (status) {
      case 'focus':
        return {
          icon: '🟢',
          text: '집중',
          color: '#10b981',
          bgColor: 'rgba(16, 185, 129, 0.1)',
          borderColor: 'rgba(16, 185, 129, 0.3)',
        };
      case 'caution':
        return {
          icon: '🟡',
          text: '주의',
          color: '#f59e0b',
          bgColor: 'rgba(245, 158, 11, 0.1)',
          borderColor: 'rgba(245, 158, 11, 0.3)',
        };
      case 'off-track':
        return {
          icon: '🔴',
          text: '안건 이탈',
          color: '#ef4444',
          bgColor: 'rgba(239, 68, 68, 0.1)',
          borderColor: 'rgba(239, 68, 68, 0.3)',
        };
      default:
        return {
          icon: '⚪',
          text: '대기',
          color: '#6b7280',
          bgColor: 'rgba(107, 116, 128, 0.1)',
          borderColor: 'rgba(107, 116, 128, 0.3)',
        };
    }
  };

  const focusConfig = getFocusConfig(focusStatus);

  return (
    <Box
      sx={{
        height: '100%',
        bgcolor: '#060913',
        borderBottom: '1px solid #1f2937',
        display: 'flex',
        alignItems: 'center',
        px: 3,
        gap: 2,
      }}
    >
      {/* 회의 정보 버튼 */}
      <IconButton
        onClick={onInfoClick}
        sx={{
          width: 40,
          height: 40,
          bgcolor: 'rgba(100, 116, 139, 0.1)',
          border: '1px solid rgba(100, 116, 139, 0.2)',
          color: '#94a3b8',
          '&:hover': {
            bgcolor: 'rgba(100, 116, 139, 0.2)',
            color: '#14b8a6',
          },
        }}
      >
        <Info size={20} />
      </IconButton>

      {/* 현재 안건 */}
      <Stack direction="row" spacing={1.5} alignItems="center" flex={2}>
        <Typography
          sx={{
            fontSize: '13px',
            fontWeight: 600,
            color: '#6b7280',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}
        >
          현재 안건
        </Typography>
        <Typography
          sx={{
            fontSize: '18px',
            fontWeight: 700,
            color: 'white',
          }}
        >
          {currentAgenda}
        </Typography>
      </Stack>

      {/* 도킹된 타이머 (숨김 상태일 때 표시) */}
      {dockedTimerVisible && (
        <Chip
          icon={<Clock size={16} color={dockedStyle.color} />}
          label={dockedTime}
          onClick={onUndock}
          sx={{
            ...dockedStyle,
            fontWeight: 700,
            fontSize: '14px',
            height: '36px',
            cursor: 'pointer',
            px: 1,
            animation: dockedTimerStatus === 'ended' ? 'pulse-docked 2s infinite' : 'fadeIn 0.3s ease',
            '@keyframes fadeIn': {
              from: { opacity: 0, transform: 'scale(0.9)' },
              to: { opacity: 1, transform: 'scale(1)' },
            },
            '@keyframes pulse-docked': {
              '0%': { boxShadow: `0 0 0 0 ${dockedStyle.color}40` },
              '70%': { boxShadow: `0 0 0 6px ${dockedStyle.color}00` },
              '100%': { boxShadow: `0 0 0 0 ${dockedStyle.color}00` },
            },
            '&:hover': {
              filter: 'brightness(1.2)',
            },
          }}
        />
      )}

      {/* 안건 집중도 */}
      <Box>
        <Chip
          icon={<span style={{ fontSize: '16px' }}>{focusConfig.icon}</span>}
          label={focusConfig.text}
          sx={{
            bgcolor: focusConfig.bgColor,
            border: `1px solid ${focusConfig.borderColor}`,
            color: focusConfig.color,
            fontWeight: 600,
            fontSize: '14px',
            height: '36px',
            px: 1,
          }}
        />
      </Box>

      {/* 타이머 */}
      <Stack direction="row" spacing={2} alignItems="center">
        <Stack direction="row" spacing={1} alignItems="center">
          <Clock size={18} color="#14b8a6" />
          <Stack>
            <Typography sx={{ fontSize: '11px', color: '#6b7280', lineHeight: 1 }}>
              안건
            </Typography>
            <Typography
              sx={{
                fontSize: '18px',
                fontWeight: 700,
                color: '#14b8a6',
                fontVariantNumeric: 'tabular-nums',
                lineHeight: 1.2,
              }}
            >
              {timer}
            </Typography>
          </Stack>
        </Stack>

        <Box sx={{ width: '1px', height: '40px', bgcolor: '#1f2937' }} />

        <Stack direction="row" spacing={1} alignItems="center">
          <Clock size={18} color="#6b7280" />
          <Stack>
            <Typography sx={{ fontSize: '11px', color: '#6b7280', lineHeight: 1 }}>
              전체
            </Typography>
            <Typography
              sx={{
                fontSize: '16px',
                fontWeight: 600,
                color: '#9ca3af',
                fontVariantNumeric: 'tabular-nums',
                lineHeight: 1.2,
              }}
            >
              {totalTime}
            </Typography>
          </Stack>
        </Stack>
      </Stack>

      {/* 참가자 수 */}
      <Chip
        icon={<Users size={16} color="#9ca3af" />}
        label={`${participantCount}명 참여 중`}
        size="small"
        sx={{
          bgcolor: 'rgba(100, 116, 139, 0.1)',
          color: '#9ca3af',
          fontWeight: 500,
        }}
      />
    </Box>
  );
};

export default ViewingArea;
