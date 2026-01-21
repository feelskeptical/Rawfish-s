import { Box, TextField, Typography, IconButton, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';

const AgendaItem = ({ agenda, index, onChange, onRemove, canRemove }) => {
  const theme = useTheme();

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Box
        sx={{
          p: 2,
          mb: 2,
          borderRadius: 2,
          bgcolor: theme.palette.background.paper,
          border: `1px solid ${theme.palette.border.primary}`,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            mb: 2,
          }}
        >
          <Typography
            variant="subtitle2"
            sx={{
              px: 1.5,
              py: 0.5,
              borderRadius: 1,
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              color: theme.palette.primary.main,
              fontWeight: 600,
              fontSize: '0.75rem',
            }}
          >
            안건 {index + 1}
          </Typography>
          {canRemove && (
            <IconButton
              size="small"
              onClick={() => onRemove(index)}
              sx={{
                ml: 'auto',
                color: theme.palette.error.main,
                '&:hover': {
                  bgcolor: alpha(theme.palette.error.main, 0.1),
                },
              }}
            >
              <Trash2 size={18} />
            </IconButton>
          )}
        </Box>

        <TextField
          fullWidth
          required
          label="안건 제목"
          placeholder="안건 제목을 입력하세요"
          value={agenda.title}
          onChange={(e) => onChange(index, 'title', e.target.value)}
          sx={{ mb: 2 }}
        />

        <TextField
          fullWidth
          label="예상 소요 시간"
          placeholder="예: 30분, 1시간 (선택사항)"
          value={agenda.estimatedTime}
          onChange={(e) => onChange(index, 'estimatedTime', e.target.value)}
        />
      </Box>
    </motion.div>
  );
};

export default AgendaItem;
