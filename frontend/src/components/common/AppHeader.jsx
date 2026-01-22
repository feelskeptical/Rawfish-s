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
import { User, LogOut } from 'lucide-react';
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

  const handleLogoClick = () => {
    if (isAuthenticated) {
      navigate('/home');
    } else {
      navigate('/');
    }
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

        {isAuthenticated && (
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
                    },
                  }}
                >
                  <MenuItem
                    onClick={handleLogoutClick}
                    sx={{
                      gap: 1,
                      color: theme.palette.error.main,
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
        )}
      </Toolbar>
    </AppBar>
  );
};

export default AppHeader;
