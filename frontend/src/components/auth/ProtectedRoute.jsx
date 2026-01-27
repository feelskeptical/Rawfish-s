import { Navigate } from 'react-router-dom';
import { useRecoilValue } from 'recoil';
import { authState } from '../../store/authState';
import { Box, CircularProgress } from '@mui/material';
import { useTheme } from '@mui/material/styles';

const ProtectedRoute = ({ children }) => {
  const auth = useRecoilValue(authState);
  const theme = useTheme();

  if (auth.loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          bgcolor: theme.palette.background.default,
        }}
      >
        <CircularProgress sx={{ color: theme.palette.primary.main }} />
      </Box>
    );
  }

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default ProtectedRoute;
