import {
  AppBar,
  Toolbar,
  Typography,
  Box,
  IconButton,
  Button,
  MenuItem,
  MenuList,
  Paper,
  Popper,
  ClickAwayListener,
  Grow,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { User, LogOut, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState, useRef } from 'react';

const AppHeader = ({
  username,
  isAuthenticated = false,
  onLogout,
  variant = 'menu' // 'menu' or 'button'
}) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);

  const handleMenuToggle = () => {
    setOpen((prevOpen) => !prevOpen);
  };

  const handleMenuClose = (event) => {
    if (anchorRef.current && anchorRef.current.contains(event.target)) {
      return;
    }
    setOpen(false);
  };

  const handleLogoutClick = () => {
    setOpen(false);
    onLogout();
  };

  const handleHomeClick = () => {
    setOpen(false);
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
      <Toolbar sx={{ justifyContent: 'space-between', py: 1.5 }}>
        <Box
          onClick={handleLogoClick}
          sx={{
            cursor: "pointer",
            transition: "all 0.3s ease",
            "&:hover": {
              transform: "translateY(-2px)",
            },
          }}
        >
          <Typography
            variant="h4"
            sx={{
              fontWeight: 900,
              fontSize: { xs: "1.5rem", sm: "1.75rem", md: "2rem" },
              background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.light} 50%, ${theme.palette.secondary.main} 100%)`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: "0.02em",
              textShadow: `0 2px 10px ${alpha(theme.palette.primary.main, 0.3)}`,
            }}
          >
            로피시즈
          </Typography>
        </Box>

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
                  ref={anchorRef}
                  onClick={handleMenuToggle}
                  sx={{
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    '&:hover': {
                      bgcolor: alpha(theme.palette.primary.main, 0.2),
                    },
                  }}
                >
                  <User size={20} color={theme.palette.primary.main} />
                </IconButton>
                <Popper
                  open={open}
                  anchorEl={anchorRef.current}
                  placement="bottom-end"
                  transition
                  disablePortal
                  sx={{ zIndex: 1300 }}
                >
                  {({ TransitionProps }) => (
                    <Grow {...TransitionProps} style={{ transformOrigin: 'right top' }}>
                      <Paper
                        elevation={0}
                        sx={{
                          bgcolor: theme.palette.background.card,
                          border: `1px solid ${theme.palette.border.primary}`,
                          mt: 1,
                          minWidth: 180,
                          borderRadius: '12px',
                          boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
                        }}
                      >
                        <ClickAwayListener onClickAway={handleMenuClose}>
                          <MenuList autoFocusItem={open}>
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
                          </MenuList>
                        </ClickAwayListener>
                      </Paper>
                    </Grow>
                  )}
                </Popper>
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
