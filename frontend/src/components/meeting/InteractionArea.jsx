import React from 'react';
import { Box, Stack, IconButton, Typography } from '@mui/material';
import { Mic, MicOff, Video, VideoOff, MonitorUp, Hand, Settings, PhoneOff, Clock } from 'lucide-react';

const InteractionArea = ({
  isMicOn,
  isCameraOn,
  isScreenSharing,
  onMicToggle,
  onCameraToggle,
  onScreenShareToggle,
  onSpeakRequest,
  onLeave,
  onTimerClick,
}) => {
  const ActionButton = ({ icon, label, isActive, critical, onClick }) => (
    <Stack alignItems="center" spacing={0.5}>
      <IconButton
        onClick={onClick}
        sx={{
          width: 56,
          height: 56,
          bgcolor: critical
            ? 'rgba(239, 68, 68, 0.15)'
            : isActive
            ? 'rgba(20, 184, 166, 0.15)'
            : 'rgba(100, 116, 139, 0.1)',
          border: critical
            ? '2px solid rgba(239, 68, 68, 0.3)'
            : isActive
            ? '2px solid rgba(20, 184, 166, 0.3)'
            : '2px solid rgba(100, 116, 139, 0.2)',
          color: critical
            ? '#ef4444'
            : isActive
            ? '#14b8a6'
            : '#94a3b8',
          transition: 'all 0.2s ease',
          '&:hover': {
            bgcolor: critical
              ? 'rgba(239, 68, 68, 0.25)'
              : isActive
              ? 'rgba(20, 184, 166, 0.25)'
              : 'rgba(100, 116, 139, 0.2)',
            transform: 'translateY(-2px)',
          },
          '&:active': {
            transform: 'translateY(0)',
          },
        }}
      >
        {icon}
      </IconButton>
      <Typography
        sx={{
          fontSize: '12px',
          fontWeight: 500,
          color: critical
            ? '#ef4444'
            : isActive
            ? '#14b8a6'
            : '#9ca3af',
        }}
      >
        {label}
      </Typography>
    </Stack>
  );

  return (
    <Box
      sx={{
        height: '100%',
        bgcolor: '#060913',
        borderTop: '1px solid #1f2937',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        px: 4,
      }}
    >
      <Stack direction="row" spacing={3} alignItems="center">
        <ActionButton
          icon={isMicOn ? <Mic size={24} /> : <MicOff size={24} />}
          label={isMicOn ? '음소거' : '음소거 해제'}
          isActive={isMicOn}
          critical={!isMicOn}
          onClick={onMicToggle}
        />

        <ActionButton
          icon={isCameraOn ? <Video size={24} /> : <VideoOff size={24} />}
          label={isCameraOn ? '비디오 끄기' : '비디오 켜기'}
          isActive={isCameraOn}
          critical={!isCameraOn}
          onClick={onCameraToggle}
        />

        <ActionButton
          icon={<MonitorUp size={24} />}
          label={isScreenSharing ? '공유 중지' : '화면 공유'}
          isActive={isScreenSharing}
          onClick={onScreenShareToggle}
        />

        <ActionButton
          icon={<Hand size={24} />}
          label="발언 요청"
          isActive={false}
          onClick={onSpeakRequest}
        />

        <Box
          sx={{
            width: '2px',
            height: '48px',
            bgcolor: '#1f2937',
            mx: 1,
          }}
        />

        <ActionButton
          icon={<Clock size={24} />}
          label="타이머"
          isActive={false}
          onClick={onTimerClick}
        />

        <ActionButton
          icon={<Settings size={24} />}
          label="설정"
          isActive={false}
          onClick={() => {}}
        />

        <Box
          sx={{
            width: '2px',
            height: '48px',
            bgcolor: '#1f2937',
            mx: 1,
          }}
        />

        <Stack alignItems="center" spacing={0.5}>
          <IconButton
            onClick={onLeave}
            sx={{
              width: 56,
              height: 56,
              bgcolor: 'rgba(239, 68, 68, 0.15)',
              border: '2px solid rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
              transition: 'all 0.2s ease',
              '&:hover': {
                bgcolor: 'rgba(239, 68, 68, 0.25)',
                transform: 'translateY(-2px)',
              },
              '&:active': {
                transform: 'translateY(0)',
              },
            }}
          >
            <PhoneOff size={24} />
          </IconButton>
          <Typography
            sx={{
              fontSize: '12px',
              fontWeight: 600,
              color: '#ef4444',
            }}
          >
            나가기
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
};

export default InteractionArea;
