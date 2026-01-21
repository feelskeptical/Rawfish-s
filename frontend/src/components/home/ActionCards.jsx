import { Box, Card, CardContent, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { motion } from 'framer-motion';
import { Plus, LogIn } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const ActionCards = () => {
  const theme = useTheme();
  const navigate = useNavigate();

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5 },
    },
  };

  const actions = [
    {
      icon: Plus,
      title: '새 회의 시작',
      description: '새로운 회의를 생성하고 참가자를 초대하세요',
      path: '/create',
    },
    {
      icon: LogIn,
      title: '회의 참가',
      description: '회의 ID를 입력하여 진행 중인 회의에 참가하세요',
      path: '/join',
    },
  ];

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
        gap: 3,
        mb: 8,
      }}
    >
      {actions.map((action) => (
        <motion.div
          key={action.title}
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
        >
          <Card
            sx={{
              height: '100%',
              bgcolor: theme.palette.background.card,
              borderRadius: 3,
              border: `2px solid ${theme.palette.border.primary}`,
              cursor: 'pointer',
              transition: 'all 0.3s ease',
              '&:hover': {
                borderColor: theme.palette.primary.main,
                boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.2)}`,
              },
            }}
            onClick={() => navigate(action.path)}
          >
            <CardContent
              sx={{
                p: { xs: 3, sm: 4 },
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: { xs: 200, sm: 250 },
              }}
            >
              <Box
                sx={{
                  width: 80,
                  height: 80,
                  borderRadius: 3,
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  mb: 3,
                }}
              >
                <action.icon size={40} color={theme.palette.primary.main} />
              </Box>
              <Typography
                variant="h4"
                sx={{
                  mb: 2,
                  fontWeight: 600,
                  fontSize: { xs: '1.5rem', sm: '2rem' },
                }}
              >
                {action.title}
              </Typography>
              <Typography
                variant="body1"
                sx={{
                  color: theme.palette.text.secondary,
                  textAlign: 'center',
                }}
              >
                {action.description}
              </Typography>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </Box>
  );
};

export default ActionCards;
