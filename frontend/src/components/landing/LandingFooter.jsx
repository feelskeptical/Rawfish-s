import { Box, Container, Typography, useTheme } from '@mui/material';

const LandingFooter = () => {
  const theme = useTheme();

  return (
    <Box
      sx={{
        borderTop: `1px solid ${theme.palette.border.primary}`,
        py: 4,
        textAlign: 'center',
      }}
    >
      <Container maxWidth="lg">
        <Typography
          variant="body2"
          sx={{ color: theme.palette.text.disabled }}
        >
          © 2026 RawFish's. All rights reserved.
        </Typography>
      </Container>
    </Box>
  );
};

export default LandingFooter;
