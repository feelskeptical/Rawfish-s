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
        '& .MuiOutlinedInput-input': {
          color: theme.palette.text.primary,
        },
        '& .MuiInputLabel-root': {
          color: theme.palette.text.secondary,
        },
        '& .MuiOutlinedInput-input::placeholder': {
          color: theme.palette.text.disabled,
          opacity: 0.7,
        },
        ...sx,
      }}
    />
  );
};

export default FormField;
