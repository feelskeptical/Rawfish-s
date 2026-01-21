import { TextField, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';

const FormField = ({ sx, ...props }) => {
  const theme = useTheme();

  return (
    <TextField
      fullWidth
      {...props}
      sx={{
        '& .MuiOutlinedInput-root': {
          bgcolor: theme.palette.background.elevated,
          '&:hover': {
            bgcolor: alpha(theme.palette.background.elevated, 0.8),
          },
          '&.Mui-focused': {
            bgcolor: theme.palette.background.elevated,
          },
        },
        ...sx,
      }}
    />
  );
};

export default FormField;
