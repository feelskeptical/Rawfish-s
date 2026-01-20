import { Box, Typography, useTheme } from '@mui/material';
import { motion } from 'framer-motion';

const WelcomeSection = ({ username }) => {
  const theme = useTheme();

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5 },
    },
  };

  return (
    <motion.div variants={itemVariants}>
      <Box sx={{ mb: 6 }}>
        <Typography
          variant="h3"
          sx={{
            mb: 1,
            fontWeight: 700,
            fontSize: { xs: '1.75rem', sm: '2.5rem', md: '3rem' },
          }}
        >
          안녕하세요, {username}님
        </Typography>
        <Typography
          variant="h6"
          sx={{
            color: theme.palette.text.secondary,
            fontSize: { xs: '1rem', sm: '1.125rem' },
          }}
        >
          오늘은 어떤 회의를 진행하시겠습니까?
        </Typography>
      </Box>
    </motion.div>
  );
};

export default WelcomeSection;
