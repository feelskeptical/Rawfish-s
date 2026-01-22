import {
  AppBar,
  Toolbar,
  Typography,
  Box,
  IconButton,
  Button,
  Menu,
  MenuItem,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { User, LogOut, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';

const AppHeader = ({
  username,
  isAuthenticated = false,
  onLogout,
  variant = 'menu' // 'menu' or 'button'
}) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState(null);

  const handleMenuOpen = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleLogoutClick = () => {
    handleMenuClose();
    onLogout();
  };

  const handleHomeClick = () => {
    handleMenuClose();
    navigate('/mypage');
  };

  const handleLogoClick = () => {
    navigate('/');
  };

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: alpha(theme.palette.background.paper, 0.8),
        backdropFilter: 'blur(10px)',
        borderBottom: `1px solid ${theme.palette.border.primary}`,
      }}
    >
      <Toolbar sx={{ justifyContent: 'space-between', py: 1 }}>
        <Typography
          variant="h5"
          sx={{
            fontWeight: 700,
            background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.light} 100%)`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            cursor: 'pointer',
          }}
          onClick={handleLogoClick}
        >
          RawFish's
        </Typography>

        {isAuthenticated ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {username && (
              <Typography
                sx={{
                  display: { xs: 'none', sm: 'block' },
                  color: theme.palette.text.secondary,
                }}
              >
                {username}
              </Typography>
            )}

            {variant === 'menu' ? (
              <>
                <IconButton
                  onClick={handleMenuOpen}
                  sx={{
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    '&:hover': {
                      bgcolor: alpha(theme.palette.primary.main, 0.2),
                    },
                  }}
                >
                  <User size={20} color={theme.palette.primary.main} />
                </IconButton>
                <Menu
                  anchorEl={anchorEl}
                  open={Boolean(anchorEl)}
                  onClose={handleMenuClose}
                  PaperProps={{
                    sx: {
                      bgcolor: theme.palette.background.card,
                      border: `1px solid ${theme.palette.border.primary}`,
                      mt: 1,
                      minWidth: 180,
                    },
                  }}
                  transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                  anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                >
                  <MenuItem
                    onClick={handleHomeClick}
                    sx={{
                      gap: 1.5,
                      color: theme.palette.text.primary,
                      py: 1.5,
                    }}
                  >
                    <User size={18} />
                    마이페이지
                  </MenuItem>
                  <MenuItem
                    onClick={handleLogoutClick}
                    sx={{
                      gap: 1.5,
                      color: theme.palette.error.main,
                      py: 1.5,
                    }}
                  >
                    <LogOut size={18} />
                    로그아웃
                  </MenuItem>
                </Menu>
              </>
            ) : (
              <Button
                variant="outlined"
                startIcon={<LogOut size={18} />}
                onClick={onLogout}
                sx={{
                  borderColor: theme.palette.border.primary,
                  color: theme.palette.text.primary,
                  '&:hover': {
                    borderColor: theme.palette.error.main,
                    color: theme.palette.error.main,
                    bgcolor: alpha(theme.palette.error.main, 0.05),
                  },
                }}
              >
                로그아웃
              </Button>
            )}
          </Box>
        ) : (
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              onClick={() => navigate('/login')}
              sx={{
                borderColor: theme.palette.primary.main,
                color: theme.palette.primary.main,
                '&:hover': {
                  borderColor: theme.palette.primary.light,
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                },
              }}
            >
              로그인
            </Button>
            <Button
              variant="contained"
              onClick={() => navigate('/signup')}
              sx={{
                bgcolor: theme.palette.primary.main,
                '&:hover': {
                  bgcolor: theme.palette.primary.dark,
                  },
              }}
            >
              회원가입
            </Button>
          </Box>
        )}
      </Toolbar>
    </AppBar>
  );
};

export default AppHeader;
