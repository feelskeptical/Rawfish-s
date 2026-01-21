import { Alert, useTheme } from '@mui/material';
import { motion } from 'framer-motion';

const FormError = ({ message }) => {
  const theme = useTheme();

  if (!message) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Alert
        severity="error"
        sx={{
          bgcolor: theme.palette.error.light,
          border: `1px solid ${theme.palette.error.border}`,
          color: theme.palette.error.main,
        }}
      >
        {message}
      </Alert>
    </motion.div>
  );
};

export default FormError;
