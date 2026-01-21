import { Box, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { motion } from 'framer-motion';

const HeroVisual = () => {
  const theme = useTheme();

  return (
    <Box
      sx={{
        position: 'relative',
        display: { xs: 'none', md: 'block' },
      }}
    >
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
            overflow: 'hidden',
            boxShadow: `0 20px 60px ${alpha(theme.palette.primary.main, 0.15)}`,
          }}
        >
          {/* Card Header */}
          <Box
            sx={{
              p: 2,
              borderBottom: `1px solid ${theme.palette.border.primary}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: '#FF5F56' }} />
              <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: '#FFBD2E' }} />
              <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: '#27C93F' }} />
            </Box>
            <Box
              sx={{
                px: 2,
                py: 0.5,
                borderRadius: 1,
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                color: theme.palette.primary.main,
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >
              회의실
            </Box>
          </Box>

          {/* Card Body */}
          <Box sx={{ p: 3, display: 'flex', gap: 2 }}>
            {/* Video Grid */}
            <Box sx={{ flex: 1 }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 1.5,
                }}
              >
                {[1, 2, 3, 4].map((i) => (
                  <Box
                    key={i}
                    sx={{
                      aspectRatio: '4/3',
                      borderRadius: 2,
                      bgcolor: theme.palette.background.elevated,
                      border: i === 3 ? `2px solid ${theme.palette.success.main}` : `1px solid ${theme.palette.border.primary}`,
                      position: 'relative',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {/* Avatar */}
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        background: `linear-gradient(135deg, ${theme.palette.primary.main}, ${theme.palette.primary.light})`,
                      }}
                    />
                    {/* Name Tag */}
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 8,
                        left: 8,
                        px: 1,
                        py: 0.5,
                        borderRadius: 1,
                        bgcolor: alpha('#000', 0.7),
                        color: '#fff',
                        fontSize: '0.65rem',
                        fontWeight: 500,
                      }}
                    >
                      {i === 3 ? '발언 중' : `참가자 ${i}`}
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>

            {/* Agenda Sidebar */}
            <Box
              sx={{
                width: 200,
                bgcolor: theme.palette.background.elevated,
                borderRadius: 2,
                border: `1px solid ${theme.palette.border.primary}`,
                p: 2,
              }}
            >
              <Box
                sx={{
                  px: 1.5,
                  py: 0.75,
                  borderRadius: 1,
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  color: theme.palette.primary.main,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  textAlign: 'center',
                  mb: 2,
                }}
              >
                안건
              </Box>

              {[
                { label: '프로젝트 현황 공유', status: 'completed' },
                { label: '다음 스프린트 계획', status: 'active' },
                { label: '기술 스택 논의', status: 'pending' },
              ].map((agenda, i) => (
                <Box
                  key={i}
                  sx={{
                    px: 1.5,
                    py: 1,
                    mb: 1,
                    borderRadius: 1.5,
                    bgcolor:
                      agenda.status === 'completed'
                        ? alpha(theme.palette.success.main, 0.1)
                        : agenda.status === 'active'
                        ? alpha(theme.palette.primary.main, 0.15)
                        : theme.palette.background.paper,
                    border: `1px solid ${
                      agenda.status === 'completed'
                        ? theme.palette.success.border
                        : agenda.status === 'active'
                        ? theme.palette.primary.main
                        : theme.palette.border.primary
                    }`,
                    fontSize: '0.7rem',
                    color:
                      agenda.status === 'completed'
                        ? theme.palette.success.main
                        : agenda.status === 'active'
                        ? theme.palette.primary.main
                        : theme.palette.text.secondary,
                    fontWeight: agenda.status === 'active' ? 600 : 400,
                    textDecoration: agenda.status === 'completed' ? 'line-through' : 'none',
                  }}
                >
                  {agenda.label}
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </motion.div>
    </Box>
  );
};

export default HeroVisual;
