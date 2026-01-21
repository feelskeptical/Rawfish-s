import React, { useState, useEffect } from 'react';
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
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { X, Mic, Video } from 'lucide-react';

const DeviceSettingsDialog = ({
  open,
  onClose,
  videoDevices = [],
  audioDevices = [],
  selectedVideoDeviceId,
  selectedAudioDeviceId,
  onVideoDeviceChange,
  onAudioDeviceChange,
}) => {
  const theme = useTheme();
  const [localVideoDevice, setLocalVideoDevice] = useState(selectedVideoDeviceId || '');
  const [localAudioDevice, setLocalAudioDevice] = useState(selectedAudioDeviceId || '');

  useEffect(() => {
    setLocalVideoDevice(selectedVideoDeviceId || '');
    setLocalAudioDevice(selectedAudioDeviceId || '');
  }, [selectedVideoDeviceId, selectedAudioDeviceId]);

  const handleApply = () => {
    if (localVideoDevice && localVideoDevice !== selectedVideoDeviceId) {
      onVideoDeviceChange(localVideoDevice);
    }
    if (localAudioDevice && localAudioDevice !== selectedAudioDeviceId) {
      onAudioDeviceChange(localAudioDevice);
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
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          pb: 2,
        }}
      >
        <Typography sx={{ fontSize: '20px', fontWeight: 700 }}>
          디바이스 설정
        </Typography>
        <IconButton onClick={onClose} size="small">
          <X size={20} />
        </IconButton>
      </DialogTitle>

      <Divider />

      <DialogContent sx={{ pt: 3 }}>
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

          {/* 버튼 */}
          <Stack direction="row" spacing={2} sx={{ pt: 2 }}>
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
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default DeviceSettingsDialog;
