import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Stack,
  useTheme,
  IconButton,
  LinearProgress,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { motion } from 'framer-motion';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  ArrowRight,
  Settings,
  Check,
  AlertCircle,
} from 'lucide-react';
import LoadingButton from '../components/common/LoadingButton';

const MediaSetupPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [devices, setDevices] = useState({ video: [], audio: [] });
  const [selectedDevices, setSelectedDevices] = useState({ video: '', audio: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);

  // URL에서 meetingCode, nickname, token, roomUrl, isHost, isFirstJoin 가져오기
  const { meetingCode, nickname, token, roomUrl, isHost, isFirstJoin } = location.state || {};

  console.log('🔍 MediaSetupPage received:', { meetingCode, nickname, token, roomUrl, isHost, isFirstJoin });

  useEffect(() => {
    initializeMedia();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Update video element when stream or videoEnabled changes
  useEffect(() => {
    if (stream && videoRef.current && videoEnabled) {
      videoRef.current.srcObject = stream;
    }
  }, [stream, videoEnabled]);

  const initializeMedia = async () => {
    try {
      // Get available devices
      const deviceList = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = deviceList.filter(device => device.kind === 'videoinput');
      const audioDevices = deviceList.filter(device => device.kind === 'audioinput');

      setDevices({
        video: videoDevices,
        audio: audioDevices,
      });

      // Get media stream
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      setStream(mediaStream);
      streamRef.current = mediaStream;

      // Set default devices
      const videoTrack = mediaStream.getVideoTracks()[0];
      const audioTrack = mediaStream.getAudioTracks()[0];
      setSelectedDevices({
        video: videoTrack.getSettings().deviceId,
        audio: audioTrack.getSettings().deviceId,
      });

      // Setup audio level monitoring
      setupAudioMonitoring(mediaStream);

      setLoading(false);
    } catch (err) {
      console.error('Media initialization error:', err);
      setError('카메라 또는 마이크에 접근할 수 없습니다. 권한을 확인해주세요.');
      setLoading(false);
    }
  };

  const setupAudioMonitoring = (mediaStream) => {
    // Close existing context if any
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
    }

    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    audioContextRef.current = audioContext;

    const analyser = audioContext.createAnalyser();
    const microphone = audioContext.createMediaStreamSource(mediaStream);
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    microphone.connect(analyser);
    analyser.fftSize = 256;

    const detectAudio = () => {
      if (audioContext.state === 'closed') return;

      analyser.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
      setAudioLevel(Math.min(average / 128 * 100, 100));
      requestAnimationFrame(detectAudio);
    };

    detectAudio();
  };

  const toggleVideo = async () => {
    const newVideoEnabled = !videoEnabled;
    setVideoEnabled(newVideoEnabled);
    await refreshMediaStream(newVideoEnabled, audioEnabled);
  };

  const toggleAudio = async () => {
    const newAudioEnabled = !audioEnabled;
    setAudioEnabled(newAudioEnabled);
    await refreshMediaStream(videoEnabled, newAudioEnabled);
  };

  const refreshMediaStream = async (targetVideoEnabled, targetAudioEnabled) => {
    try {
      // 1. Stop existing tracks to ensure hardware light goes off
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      // 2. Prepare constraints based on enabled state and selected devices
      const constraints = {
        video: targetVideoEnabled 
          ? (selectedDevices.video ? { deviceId: { exact: selectedDevices.video } } : true)
          : false,
        audio: targetAudioEnabled 
          ? (selectedDevices.audio ? { deviceId: { exact: selectedDevices.audio } } : true)
          : false,
      };

      // 3. If both are disabled, just clear stream and return
      if (!targetVideoEnabled && !targetAudioEnabled) {
        setStream(null);
        streamRef.current = null;
        return;
      }

      // 4. Get new stream
      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      
      // 5. Update state and refs
      setStream(newStream);
      streamRef.current = newStream;

      // 6. Setup audio monitoring if audio is present
      if (targetAudioEnabled) {
        setupAudioMonitoring(newStream);
      }

    } catch (err) {
      console.error('Error refreshing media stream:', err);
      setError('장치 상태를 변경하는 중 오류가 발생했습니다.');
    }
  };

  const handleDeviceChange = async (type, deviceId) => {
    try {
      const newSelectedDevices = { ...selectedDevices, [type]: deviceId };
      setSelectedDevices(newSelectedDevices);

      // Stop existing tracks
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      const constraints = {
        video: videoEnabled 
          ? (type === 'video' ? { deviceId: { exact: deviceId } } : (newSelectedDevices.video ? { deviceId: { exact: newSelectedDevices.video } } : true))
          : false,
        audio: audioEnabled 
          ? (type === 'audio' ? { deviceId: { exact: deviceId } } : (newSelectedDevices.audio ? { deviceId: { exact: newSelectedDevices.audio } } : true))
          : false,
      };

      if (!videoEnabled && !audioEnabled) {
        return;
      }

      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(newStream);
      streamRef.current = newStream;
      
      if (audioEnabled) {
        setupAudioMonitoring(newStream);
      }
    } catch (err) {
      console.error('Device change error:', err);
      setError('장치 변경에 실패했습니다.');
    }
  };

  const handleJoinMeeting = () => {
    if (!meetingCode) {
      navigate('/join');
      return;
    }

    // Save media preferences
    localStorage.setItem('mediaPreferences', JSON.stringify({
      videoEnabled,
      audioEnabled,
      devices: selectedDevices,
    }));

    console.log('🔍 MediaSetupPage navigating with:', { nickname, videoEnabled, audioEnabled, token, roomUrl, isHost, isFirstJoin });

    // Navigate to meeting room
    navigate(`/meeting/${meetingCode}`, {
      state: {
        nickname,
        videoEnabled,
        audioEnabled,
        token, // ✅ LiveKit 토큰 전달
        roomUrl,
        isHost,
        isFirstJoin,
      },
    });
  };

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: theme.palette.background.default,
        }}
      >
        <Typography>미디어 장치를 설정하는 중...</Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: theme.palette.background.default,
        py: { xs: 4, sm: 6, md: 8 },
      }}
    >
      <Container maxWidth="md">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          {/* Header */}
          <Box sx={{ textAlign: 'center', mb: 4 }}>
            <Box
              sx={{
                width: 80,
                height: 80,
                borderRadius: 3,
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mx: 'auto',
                mb: 3,
              }}
            >
              <Settings size={40} color={theme.palette.primary.main} />
            </Box>
            <Typography
              variant="h3"
              sx={{
                mb: 2,
                fontWeight: 700,
                fontSize: { xs: '2rem', sm: '2.5rem' },
              }}
            >
              미디어 설정
            </Typography>
            <Typography
              variant="body1"
              sx={{
                color: theme.palette.text.secondary,
                fontSize: { xs: '0.875rem', sm: '1rem' },
              }}
            >
              회의에 참가하기 전에 카메라와 마이크를 확인하세요
            </Typography>
          </Box>

          {error && (
            <Box
              sx={{
                mb: 3,
                p: 2,
                borderRadius: 2,
                bgcolor: alpha(theme.palette.error.main, 0.1),
                border: `1px solid ${theme.palette.error.border}`,
                display: 'flex',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <AlertCircle size={20} color={theme.palette.error.main} />
              <Typography sx={{ color: theme.palette.error.main, fontSize: '0.875rem' }}>
                {error}
              </Typography>
            </Box>
          )}

          <Stack spacing={3}>
            {/* Video Preview */}
            <Card
              sx={{
                bgcolor: theme.palette.background.card,
                borderRadius: 3,
                border: `1px solid ${theme.palette.border.primary}`,
              }}
            >
              <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
                  <Video size={20} style={{ verticalAlign: 'middle', marginRight: 8 }} />
                  비디오 미리보기
                </Typography>

                <Box
                  sx={{
                    position: 'relative',
                    aspectRatio: '16/9',
                    borderRadius: 2,
                    overflow: 'hidden',
                    bgcolor: theme.palette.background.elevated,
                    mb: 3,
                  }}
                >
                  {videoEnabled ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        transform: 'scaleX(-1)', // Mirror effect
                      }}
                    />
                  ) : (
                    <Box
                      sx={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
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

                <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
                  <IconButton
                    onClick={toggleVideo}
                    sx={{
                      bgcolor: videoEnabled
                        ? alpha(theme.palette.primary.main, 0.1)
                        : alpha(theme.palette.error.main, 0.1),
                      color: videoEnabled ? theme.palette.primary.main : theme.palette.error.main,
                      '&:hover': {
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
                    sx={{
                      bgcolor: audioEnabled
                        ? alpha(theme.palette.primary.main, 0.1)
                        : alpha(theme.palette.error.main, 0.1),
                      color: audioEnabled ? theme.palette.primary.main : theme.palette.error.main,
                      '&:hover': {
                        bgcolor: audioEnabled
                          ? alpha(theme.palette.primary.main, 0.2)
                          : alpha(theme.palette.error.main, 0.2),
                      },
                    }}
                  >
                    {audioEnabled ? <Mic size={20} /> : <MicOff size={20} />}
                  </IconButton>
                </Stack>

                <FormControl fullWidth sx={{ mb: 2 }}>
                  <InputLabel>카메라 선택</InputLabel>
                  <Select
                    value={selectedDevices.video}
                    onChange={(e) => handleDeviceChange('video', e.target.value)}
                    label="카메라 선택"
                  >
                    {devices.video.map((device) => (
                      <MenuItem key={device.deviceId} value={device.deviceId}>
                        {device.label || `카메라 ${device.deviceId.slice(0, 8)}`}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth sx={{ mb: 2 }}>
                  <InputLabel>마이크 선택</InputLabel>
                  <Select
                    value={selectedDevices.audio}
                    onChange={(e) => handleDeviceChange('audio', e.target.value)}
                    label="마이크 선택"
                  >
                    {devices.audio.map((device) => (
                      <MenuItem key={device.deviceId} value={device.deviceId}>
                        {device.label || `마이크 ${device.deviceId.slice(0, 8)}`}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                {/* Audio Level Indicator */}
                <Box>
                  <Typography variant="body2" sx={{ mb: 1, color: theme.palette.text.secondary }}>
                    마이크 음량 테스트
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={audioLevel}
                    sx={{
                      height: 8,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.success.main, 0.1),
                      '& .MuiLinearProgress-bar': {
                        bgcolor: theme.palette.success.main,
                      },
                    }}
                  />
                </Box>
              </CardContent>
            </Card>

            {/* Action Buttons */}
            <Stack direction="row" spacing={2}>
              <Button
                variant="outlined"
                fullWidth
                onClick={() => navigate(-1)}
                sx={{
                  py: 1.5,
                  borderColor: theme.palette.border.primary,
                  color: theme.palette.text.primary,
                }}
              >
                뒤로
              </Button>
              <LoadingButton
                variant="contained"
                fullWidth
                onClick={handleJoinMeeting}
                endIcon={<ArrowRight size={20} />}
                sx={{
                  py: 1.5,
                  bgcolor: theme.palette.primary.main,
                  '&:hover': {
                    bgcolor: theme.palette.primary.dark,
                  },
                }}
              >
                회의 참가
              </LoadingButton>
            </Stack>
          </Stack>
        </motion.div>
      </Container>
    </Box>
  );
};

export default MediaSetupPage;
