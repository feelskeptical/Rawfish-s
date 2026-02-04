import { Box, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { motion } from "framer-motion";

const HeroVisual = () => {
  const theme = useTheme();

  return (
    <Box sx={{ position: "relative", display: { xs: "none", md: "block" } }}>
      <motion.div
        initial={{ opacity: 0, x: 50 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8, delay: 0.2 }}
      >
        <Box
          sx={{
            bgcolor: theme.palette.background.card,
            borderRadius: 3,
            border: `1px solid ${theme.palette.border.primary}`,
            overflow: "hidden",
            boxShadow: `0 20px 60px ${alpha(theme.palette.primary.main, 0.15)}`,
          }}
        >
          <Box
            component="img"
            src="/landing.png"
            alt="Landing preview"
            loading="lazy"
            draggable={false}
            sx={{
              width: "100%",
              height: "auto",
              display: "block",
            }}
          />
        </Box>
      </motion.div>
    </Box>
  );
};

export default HeroVisual;
