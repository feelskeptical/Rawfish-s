import { Box, Container, Stack, Typography, IconButton } from '@mui/material';
import { useTheme, alpha } from '@mui/material/styles';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const AuthLayout = ({ children, title, subtitle }) => {
  const theme = useTheme();
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: theme.palette.background.default,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <Container maxWidth="sm">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <Box
            sx={{
              bgcolor: theme.palette.background.paper,
              borderRadius: 3,
              p: { xs: 3, sm: 4 },
              border: `1px solid ${theme.palette.border.primary}`,
              position: 'relative',
            }}
          >
            {/* 뒤로가기 버튼 */}
            <IconButton
              onClick={() => navigate('/')}
              sx={{
                position: 'absolute',
                top: 16,
                left: 16,
                color: theme.palette.text.secondary,
                '&:hover': {
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  color: theme.palette.primary.main,
                },
              }}
            >
              <ArrowLeft size={24} />
            </IconButton>

            <Stack spacing={3}>
              {/* Logo */}
              <Box textAlign="center">
                <Typography
                  variant="h4"
                  sx={{
                    fontWeight: 700,
                    color: theme.palette.primary.main,
                  }}
                >
                  RawFish's
                </Typography>
                {subtitle && (
                  <Typography variant="body2" color="text.secondary" mt={1}>
                    {subtitle}
                  </Typography>
                )}
              </Box>

              {/* Title */}
              <Typography variant="h5" sx={{ fontWeight: 600 }}>
                {title}
              </Typography>

              {/* Content */}
              {children}
            </Stack>
          </Box>
        </motion.div>
      </Container>
    </Box>
  );
};

export default AuthLayout;
