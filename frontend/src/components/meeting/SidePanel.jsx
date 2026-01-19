import React from 'react';
import { Box, Stack, Typography, Tabs, Tab, Avatar, IconButton, Tooltip } from '@mui/material';
import { FileText, Users as UsersIcon, Hand, PanelRightClose, PanelRightOpen, Mic, MicOff, Video, VideoOff } from 'lucide-react';

const SidePanel = ({ activeTab, onTabChange, transcript, speakQueue, participants, isOpen, onToggle }) => {
  
  // 닫힌 상태 (Collapsed)
  if (!isOpen) {
    return (
      <Box
        sx={{
          width: '64px',
          bgcolor: '#0f1419',
          borderLeft: '1px solid #1f2937',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          py: 2,
          transition: 'width 0.3s ease',
        }}
      >
        {/* 펼치기 버튼 */}
        <Stack
          onClick={onToggle}
          sx={{
            cursor: 'pointer',
            alignItems: 'center',
            mb: 3,
            p: 1,
            borderRadius: '12px',
            transition: 'all 0.2s',
            '&:hover': {
              bgcolor: 'rgba(20, 184, 166, 0.1)',
              '& .icon': { color: '#14b8a6' },
              '& .text': { color: '#14b8a6' },
            },
          }}
        >
          <PanelRightOpen
            size={22}
            className="icon"
            style={{ color: '#9ca3af', transition: 'color 0.2s' }}
          />
          <Typography
            className="text"
            sx={{
              fontSize: '10px',
              fontWeight: 600,
              color: '#6b7280',
              mt: 0.5,
              letterSpacing: '0.5px',
              transition: 'color 0.2s',
            }}
          >
            열기
          </Typography>
        </Stack>

        {/* 탭 아이콘 */}
        <Stack spacing={2} sx={{ mt: 2 }}>
          <TabIcon
            icon={<FileText size={22} />}
            label="스크립트"
            isActive={activeTab === 'transcript'}
            onClick={() => {
              onTabChange('transcript');
              onToggle();
            }}
          />
          <TabIcon
            icon={<Hand size={22} />}
            label="대기열"
            isActive={activeTab === 'queue'}
            onClick={() => {
              onTabChange('queue');
              onToggle();
            }}
            badge={speakQueue.length > 0 ? speakQueue.length : null}
          />
          <TabIcon
            icon={<UsersIcon size={22} />}
            label="참가자"
            isActive={activeTab === 'participants'}
            onClick={() => {
              onTabChange('participants');
              onToggle();
            }}
            badge={participants.length}
          />
        </Stack>
      </Box>
    );
  }

  // 열린 상태 (Expanded)
  return (
    <Box
      sx={{
        width: '340px',
        flexShrink: 0,
        bgcolor: '#0f1419',
        borderLeft: '1px solid #1f2937',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'width 0.3s ease',
      }}
    >
      {/* 탭 헤더 */}
      <Box sx={{ position: 'relative' }}>
        <Stack direction="row" alignItems="center" sx={{ position: 'relative' }}>
          <Tabs
            value={activeTab}
            onChange={(e, newValue) => onTabChange(newValue)}
            sx={{
              flex: 1,
              bgcolor: '#0a0f1a',
              borderBottom: '1px solid #1f2937',
              minHeight: '56px',
              '& .MuiTabs-indicator': {
                bgcolor: '#14b8a6',
                height: '3px',
              },
            }}
          >
            <Tab
              value="transcript"
              icon={<FileText size={18} />}
              iconPosition="start"
              label="스크립트"
              sx={tabStyle}
            />
            <Tab
              value="queue"
              icon={<Hand size={18} />}
              iconPosition="start"
              label="대기열"
              sx={tabStyle}
            />
            <Tab
              value="participants"
              icon={<UsersIcon size={18} />}
              iconPosition="start"
              label="참가자"
              sx={tabStyle}
            />
          </Tabs>

          {/* 접기 버튼 */}
          <Box
            sx={{
              px: 1,
              bgcolor: '#0a0f1a',
              borderBottom: '1px solid #1f2937',
              height: '56px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <Tooltip title="패널 접기">
               <IconButton
                  size="small"
                  onClick={onToggle}
                  sx={{
                    color: '#6b7280',
                    '&:hover': { color: 'white', bgcolor: 'rgba(255,255,255,0.05)' },
                  }}
               >
                  <PanelRightClose size={18} />
               </IconButton>
            </Tooltip>
          </Box>
        </Stack>
      </Box>


      {/* 탭 콘텐츠 */}
      <Box
        sx={{
          flex: 1,
          overflow: 'auto',
          '&::-webkit-scrollbar': {
            width: '6px',
          },
          '&::-webkit-scrollbar-track': {
            background: 'transparent',
          },
          '&::-webkit-scrollbar-thumb': {
            background: '#374151',
            borderRadius: '3px',
          },
        }}
      >
        {activeTab === 'transcript' && (
          <TranscriptTab transcript={transcript} />
        )}
        {activeTab === 'queue' && (
          <QueueTab speakQueue={speakQueue} />
        )}
        {activeTab === 'participants' && (
          <ParticipantsTab participants={participants} />
        )}
      </Box>
    </Box>
  );
};

// --- Sub Components ---

const tabStyle = {
  color: '#6b7280',
  fontSize: '13px',
  fontWeight: 500,
  textTransform: 'none',
  minHeight: '56px',
  gap: 0.75,
  '&.Mui-selected': {
    color: '#14b8a6',
  },
};

const TabIcon = ({ icon, label, isActive, onClick, badge }) => (
  <Tooltip title={label} placement="left">
    <Box
      onClick={onClick}
      sx={{
        width: 44,
        height: 44,
        borderRadius: '12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: isActive ? '#14b8a6' : '#6b7280',
        bgcolor: isActive ? 'rgba(20, 184, 166, 0.1)' : 'transparent',
        cursor: 'pointer',
        position: 'relative',
        '&:hover': {
          bgcolor: 'rgba(255,255,255,0.05)',
          color: isActive ? '#14b8a6' : '#9ca3af',
        },
      }}
    >
      {icon}
      {badge > 0 && (
        <Box
          sx={{
            position: 'absolute',
            top: -2,
            right: -2,
            minWidth: 16,
            height: 16,
            borderRadius: '8px',
            bgcolor: '#ef4444',
            color: 'white',
            fontSize: '10px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            px: 0.5,
          }}
        >
          {badge}
        </Box>
      )}
    </Box>
  </Tooltip>
);

// 스크립트 탭
const TranscriptTab = ({ transcript }) => {
  return (
    <Box sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography sx={{ fontSize: '15px', fontWeight: 600, color: 'white' }}>
          실시간 스크립트
        </Typography>
        <Box
          sx={{
            px: 1.5,
            py: 0.5,
            bgcolor: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
          }}
        >
          <Box
            sx={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              bgcolor: '#ef4444',
              animation: 'pulse 2s ease-in-out infinite',
              '@keyframes pulse': {
                '0%, 100%': { opacity: 1 },
                '50%': { opacity: 0.3 },
              },
            }}
          />
          <Typography sx={{ fontSize: '11px', fontWeight: 700, color: '#ef4444' }}>
            LIVE
          </Typography>
        </Box>
      </Stack>

      <Stack spacing={2}>
        {transcript.map((item, index) => (
          <Box
            key={index}
            sx={{
              p: 1.5,
              bgcolor: item.isPartial
                ? 'rgba(20, 184, 166, 0.05)'
                : 'rgba(30, 41, 59, 0.3)',
              borderLeft: item.isPartial ? '3px solid #14b8a6' : 'none',
              borderRadius: '8px',
            }}
          >
            <Stack direction="row" justifyContent="space-between" mb={0.75}>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#14b8a6' }}>
                {item.speaker}
              </Typography>
              <Typography sx={{ fontSize: '11px', color: '#6b7280' }}>
                {item.timestamp}
              </Typography>
            </Stack>
            <Typography
              sx={{
                fontSize: '13px',
                lineHeight: 1.6,
                color: item.isPartial ? '#94a3b8' : '#e5e7eb',
                fontStyle: item.isPartial ? 'italic' : 'normal',
              }}
            >
              {item.text}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
};

// 발언 대기열 탭
const QueueTab = ({ speakQueue }) => {
  return (
    <Box sx={{ p: 2 }}>
      <Typography sx={{ fontSize: '15px', fontWeight: 600, color: 'white', mb: 2 }}>
        발언 대기열
      </Typography>

      <Box
        sx={{
          p: 2,
          mb: 2.5,
          bgcolor: 'rgba(20, 184, 166, 0.05)',
          border: '1px solid rgba(20, 184, 166, 0.2)',
          borderRadius: '12px',
        }}
      >
        <Typography sx={{ fontSize: '13px', color: '#9ca3af', lineHeight: 1.6 }}>
          발언을 요청하려면 하단의 <strong style={{ color: '#14b8a6' }}>발언 요청</strong> 버튼을 클릭하세요.
        </Typography>
      </Box>

      {speakQueue.length === 0 ? (
        <Stack alignItems="center" spacing={2} py={6}>
          <UsersIcon size={48} color="#4b5563" />
          <Typography sx={{ fontSize: '14px', color: '#6b7280', textAlign: 'center' }}>
            대기 중인 발언이 없습니다
          </Typography>
        </Stack>
      ) : (
        <Stack spacing={1.5}>
          {speakQueue.map((person, index) => (
            <Box
              key={person.id}
              sx={{
                p: 2,
                bgcolor: 'rgba(30, 41, 59, 0.3)',
                border: '1px solid rgba(51, 65, 85, 0.3)',
                borderRadius: '12px',
              }}
            >
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar
                  sx={{
                    width: 32,
                    height: 32,
                    bgcolor: 'rgba(20, 184, 166, 0.2)',
                    color: '#14b8a6',
                    fontSize: '14px',
                    fontWeight: 700,
                  }}
                >
                  {index + 1}
                </Avatar>
                <Stack flex={1} spacing={0.5}>
                  <Typography sx={{ fontSize: '14px', fontWeight: 600, color: '#e5e7eb' }}>
                    {person.name}
                  </Typography>
                  <Typography sx={{ fontSize: '12px', color: '#6b7280' }}>
                    대기 시간: {person.waitTime}
                  </Typography>
                </Stack>
              </Stack>
            </Box>
          ))}
        </Stack>
      )}
    </Box>
  );
};

// 참가자 탭 (NEW)
const ParticipantsTab = ({ participants }) => {
  return (
    <Box sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography sx={{ fontSize: '15px', fontWeight: 600, color: 'white' }}>
          참가자 목록 ({participants.length})
        </Typography>
      </Stack>

      <Stack spacing={1}>
        {participants.map((participant) => (
          <Box
            key={participant.id}
            sx={{
              p: 1.5,
              bgcolor: 'rgba(30, 41, 59, 0.3)',
              borderRadius: '10px',
              border: participant.isSpeaking ? '1px solid rgba(20, 184, 166, 0.5)' : '1px solid transparent',
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1.5}>
              <Avatar
                sx={{
                  width: 36,
                  height: 36,
                  bgcolor: participant.isCameraOn ? 'transparent' : '#1f2937',
                  border: '1px solid #374151',
                  background: participant.isCameraOn
                    ? 'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)'
                    : undefined,
                  fontSize: '14px',
                  fontWeight: 600,
                }}
              >
                {participant.name[0]}
              </Avatar>
              <Stack flex={1} spacing={0}>
                <Typography sx={{ fontSize: '14px', fontWeight: 500, color: '#e5e7eb' }}>
                  {participant.name}
                </Typography>
              </Stack>
              
              <Stack direction="row" spacing={0.5}>
                 <Box
                   sx={{
                     p: 0.5,
                     borderRadius: '4px',
                     color: participant.isMicOn ? '#10b981' : '#ef4444',
                     bgcolor: participant.isMicOn ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                   }}
                 >
                   {participant.isMicOn ? <Mic size={14} /> : <MicOff size={14} />}
                 </Box>
                 <Box
                   sx={{
                     p: 0.5,
                     borderRadius: '4px',
                     color: participant.isCameraOn ? '#9ca3af' : '#ef4444',
                     bgcolor: participant.isCameraOn ? 'rgba(156, 163, 175, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                   }}
                 >
                   {participant.isCameraOn ? <Video size={14} /> : <VideoOff size={14} />}
                 </Box>
              </Stack>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Box>
  );
};

export default SidePanel;