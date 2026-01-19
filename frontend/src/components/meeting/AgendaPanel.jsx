import React from 'react';
import { Box, Stack, Typography, IconButton, Tooltip } from '@mui/material';
import { CheckCircle2, Circle, Clock, Plus, Edit3, PanelLeftClose, PanelLeftOpen, List } from 'lucide-react';

const AgendaPanel = ({ agendas, onAgendaAdd, onAgendaEdit, isOpen, onToggle }) => {
  const getStatusIcon = (status) => {
    if (status === 'completed') {
      return <CheckCircle2 size={20} color="#10b981" fill="#10b981" />;
    } else if (status === 'current') {
      return (
        <Box
          sx={{
            width: 20,
            height: 20,
            borderRadius: '50%',
            bgcolor: '#14b8a6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Box
            sx={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              bgcolor: 'white',
            }}
          />
        </Box>
      );
    }
    return <Circle size={20} color="#4b5563" />;
  };

  const getStatusStyle = (status) => {
    if (status === 'completed') {
      return {
        bgcolor: 'rgba(16, 185, 129, 0.05)',
        border: '1px solid rgba(16, 185, 129, 0.2)',
      };
    } else if (status === 'current') {
      return {
        bgcolor: 'rgba(20, 184, 166, 0.1)',
        border: '1px solid rgba(20, 184, 166, 0.3)',
      };
    }
    return {
      bgcolor: 'rgba(30, 41, 59, 0.3)',
      border: '1px solid rgba(51, 65, 85, 0.3)',
    };
  };

  // 닫힌 상태 (Collapsed)
  if (!isOpen) {
    return (
      <Box
        sx={{
          width: '64px',
          bgcolor: '#0f1419',
          borderRight: '1px solid #1f2937',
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
          <PanelLeftOpen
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

        {/* 미니 상태 표시기 */}
        <Stack spacing={1.5} alignItems="center">
          {agendas.map((agenda) => (
            <Tooltip key={agenda.id} title={agenda.title} placement="right">
              <Box
                sx={{
                  cursor: 'pointer',
                  p: 0.5,
                  borderRadius: '8px',
                  transition: 'all 0.2s',
                  '&:hover': {
                    bgcolor: 'rgba(20, 184, 166, 0.1)',
                  },
                }}
                onClick={onToggle}
              >
                {getStatusIcon(agenda.status)}
              </Box>
            </Tooltip>
          ))}
        </Stack>
      </Box>
    );
  }

  // 열린 상태 (Expanded)
  return (
    <Box
      sx={{
        width: '280px',
        flexShrink: 0,
        bgcolor: '#0f1419',
        borderRight: '1px solid #1f2937',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'width 0.3s ease',
      }}
    >
      {/* 헤더 */}
      <Box
        sx={{
          p: 2.5,
          borderBottom: '1px solid #1f2937',
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
          <Typography
            sx={{
              fontSize: '16px',
              fontWeight: 700,
              color: 'white',
            }}
          >
            안건 목록
          </Typography>
          <Tooltip title="패널 접기">
            <IconButton
              size="small"
              onClick={onToggle}
              sx={{
                color: '#6b7280',
                '&:hover': { color: 'white' },
              }}
            >
              <PanelLeftClose size={20} />
            </IconButton>
          </Tooltip>
        </Stack>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography
            sx={{
              fontSize: '13px',
              color: '#6b7280',
            }}
          >
            {agendas.filter(a => a.status === 'completed').length} / {agendas.length} 완료
          </Typography>
          <IconButton
            size="small"
            onClick={onAgendaAdd}
            sx={{
              width: 28,
              height: 28,
              bgcolor: 'rgba(20, 184, 166, 0.1)',
              border: '1px solid rgba(20, 184, 166, 0.3)',
              color: '#14b8a6',
              '&:hover': {
                bgcolor: 'rgba(20, 184, 166, 0.2)',
              },
            }}
          >
            <Plus size={16} />
          </IconButton>
        </Stack>
      </Box>


      {/* 안건 리스트 */}
      <Stack
        spacing={1.5}
        sx={{
          flex: 1,
          overflow: 'auto',
          p: 2,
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
        {agendas.map((agenda) => (
          <Box
            key={agenda.id}
            sx={{
              ...getStatusStyle(agenda.status),
              borderRadius: '12px',
              p: 2,
              transition: 'all 0.2s',
              cursor: 'pointer',
              '&:hover': {
                bgcolor:
                  agenda.status === 'current'
                    ? 'rgba(20, 184, 166, 0.15)'
                    : 'rgba(30, 41, 59, 0.5)',
                '& .edit-button': {
                  opacity: 1,
                },
              },
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="flex-start">
              <Box sx={{ pt: 0.25, flexShrink: 0 }}>
                {getStatusIcon(agenda.status)}
              </Box>
              <Stack flex={1} spacing={0.75}>
                <Typography
                  sx={{
                    fontSize: '14px',
                    fontWeight: agenda.status === 'current' ? 600 : 500,
                    color:
                      agenda.status === 'current'
                        ? '#14b8a6'
                        : agenda.status === 'completed'
                        ? '#9ca3af'
                        : '#e5e7eb',
                    lineHeight: 1.4,
                  }}
                >
                  {agenda.title}
                </Typography>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <Clock size={12} color="#6b7280" />
                  <Typography sx={{ fontSize: '12px', color: '#6b7280' }}>
                    {agenda.duration}
                  </Typography>
                </Stack>
              </Stack>
              <IconButton
                className="edit-button"
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  onAgendaEdit(agenda);
                }}
                sx={{
                  width: 24,
                  height: 24,
                  opacity: 0,
                  transition: 'opacity 0.2s',
                  color: '#6b7280',
                  '&:hover': {
                    color: '#14b8a6',
                    bgcolor: 'rgba(20, 184, 166, 0.1)',
                  },
                }}
              >
                <Edit3 size={14} />
              </IconButton>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Box>
  );
};

export default AgendaPanel;