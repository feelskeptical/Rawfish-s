import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Alert,
  Stack,
  useTheme,
  IconButton,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { LogIn, ArrowLeft } from 'lucide-react';
import LoadingButton from '../components/common/LoadingButton';
import JoinMeetingForm from '../components/join/JoinMeetingForm';
import JoinGuestNotice from '../components/join/JoinGuestNotice';
import { meetingService } from '../services/meetingService';

const JoinMeetingPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [formData, setFormData] = useState({
    meetingCode: searchParams.get('code') || '',
    nickname: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const isFormValid = !!formData.meetingCode.trim() && !!formData.nickname.trim();

  useEffect(() => {
    // Check if user is logged in
    const token = sessionStorage.getItem('accessToken');
    const user = localStorage.getItem('user');
    if (token && user) {
      setIsLoggedIn(true);
      const parsedUser = JSON.parse(user);
      setFormData(prev => ({
        ...prev,
        nickname: parsedUser.username || parsedUser.name || '',
      }));
    }
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const handleJoinMeeting = async () => {
    // Validation
    if (!formData.meetingCode.trim()) {
      setError('회의 코드를 입력해주세요.');
      return;
    }
    if (!formData.nickname.trim()) {
      setError('닉네임을 입력해주세요.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Call API to validate meeting code
      const meetingInfo = await meetingService.joinMeeting(
        formData.meetingCode,
        formData.nickname,
      );

      // Save nickname to localStorage (for guest users)
      if (!isLoggedIn) {
        localStorage.setItem('guestNickname', formData.nickname);
      }

      const meetingId = meetingInfo?.meetingId ?? meetingInfo?.id;
      const meetingCode = meetingInfo?.joinCode || meetingInfo?.code || formData.meetingCode;

      // Navigate to media setup page first
      navigate('/media-setup', {
        state: {
          meetingCode,
          meetingId,
          nickname: formData.nickname,
        },
      });
    } catch (err) {
      setError(err.message || '회의 참가에 실패했습니다. 회의 코드를 확인해주세요.');
    } finally {
      setLoading(false);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
      },
    },
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: theme.palette.background.default,
        display: 'flex',
        alignItems: 'center',
        py: { xs: 4, sm: 6, md: 8 },
      }}
    >
      {/* Back Button */}
      <IconButton
        onClick={() => navigate('/')}
        sx={{
          position: 'absolute',
          top: { xs: 16, sm: 24 },
          left: { xs: 16, sm: 24 },
          color: theme.palette.text.secondary,
          '&:hover': {
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            color: theme.palette.primary.main,
          },
        }}
      >
        <ArrowLeft size={24} />
      </IconButton>

      <Container maxWidth="sm">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          {/* Header */}
          <motion.div variants={itemVariants}>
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
                <LogIn size={40} color={theme.palette.primary.main} />
              </Box>
              <Typography
                variant="h3"
                sx={{
                  mb: 2,
                  fontWeight: 700,
                  fontSize: { xs: '2rem', sm: '2.5rem' },
                }}
              >
                회의 참가
              </Typography>
              <Typography
                variant="body1"
                sx={{
                  color: theme.palette.text.secondary,
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                }}
              >
                참여 코드와 닉네임을 입력하여 회의에 참가하세요
              </Typography>
            </Box>
          </motion.div>

          {/* Main Card */}
          <motion.div variants={itemVariants}>
            <Card
              sx={{
                bgcolor: theme.palette.background.card,
                borderRadius: 3,
                border: `1px solid ${theme.palette.border.primary}`,
              }}
            >
              <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                <Stack spacing={3}>
                  {error && (
                    <Alert
                      severity="error"
                      sx={{
                        bgcolor: theme.palette.error.light,
                        border: `1px solid ${theme.palette.error.border}`,
                        color: theme.palette.error.main,
                      }}
                    >
                      {error}
                    </Alert>
                  )}

                  <JoinMeetingForm
                    formData={formData}
                    onChange={handleChange}
                    codeDisabled={!!searchParams.get('code')}
                    nicknameDisabled={isLoggedIn}
                    isLoggedIn={isLoggedIn}
                  />

                  {/* Join Button */}
                  <LoadingButton
                    fullWidth
                    variant="contained"
                    size="large"
                    loading={loading}
                    disabled={loading || !isFormValid}
                    onClick={handleJoinMeeting}
                    sx={{
                      py: 1.75,
                      fontSize: '1rem',
                      fontWeight: 600,
                      bgcolor: theme.palette.primary.main,
                      '&:hover': {
                        bgcolor: theme.palette.primary.dark,
                      },
                    }}
                  >
                    회의 참가하기
                  </LoadingButton>

                  {/* Guest Notice */}
                  {!isLoggedIn && <JoinGuestNotice />}
                </Stack>
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </Container>
    </Box>
  );
};

export default JoinMeetingPage;
