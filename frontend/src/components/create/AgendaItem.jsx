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
          mb: 2,
          borderRadius: 2,
          bgcolor: theme.palette.background.paper,
          border: `1px solid ${theme.palette.border.primary}`,
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          p: 2,
        }}
      >
        {/* 안건 번호 */}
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
            flexShrink: 0,
          }}
        >
          안건 {index + 1}
        </Typography>

        {/* 안건 제목 입력 */}
        <TextField
          fullWidth
          required
          size="small"
          placeholder="안건 제목을 입력하세요"
          value={agenda.title}
          onChange={(e) => onChange(index, 'title', e.target.value)}
          sx={{
            '& .MuiOutlinedInput-root': {
              bgcolor: theme.palette.background.default,
            },
          }}
        />

        {/* 삭제 버튼 */}
        {canRemove && (
          <IconButton
            size="small"
            onClick={() => onRemove(index)}
            sx={{
              color: theme.palette.error.main,
              flexShrink: 0,
              '&:hover': {
                bgcolor: alpha(theme.palette.error.main, 0.1),
              },
            }}
          >
            <Trash2 size={18} />
          </IconButton>
        )}
      </Box>
    </motion.div>
  );
};

export default AgendaItem;
