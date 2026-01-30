import { Box, TextField, Typography, IconButton, useTheme, Collapse } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { motion } from 'framer-motion';

const AgendaItem = ({ agenda, index, onChange, onRemove, canRemove, isExpanded, onToggle }) => {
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
          overflow: 'hidden',
        }}
      >
        {/* Header - Always visible */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            p: 2,
            cursor: 'pointer',
            '&:hover': {
              bgcolor: alpha(theme.palette.primary.main, 0.03),
            },
          }}
          onClick={onToggle}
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

          {/* Show title when collapsed */}
          {!isExpanded && agenda.title && (
            <Typography
              variant="body2"
              sx={{
                ml: 1,
                color: theme.palette.text.secondary,
                flex: 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {agenda.title}
            </Typography>
          )}

          <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {canRemove && (
              <IconButton
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(index);
                }}
                sx={{
                  color: theme.palette.error.main,
                  '&:hover': {
                    bgcolor: alpha(theme.palette.error.main, 0.1),
                  },
                }}
              >
                <Trash2 size={18} />
              </IconButton>
            )}
            <IconButton size="small" sx={{ color: theme.palette.text.secondary }}>
              {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </IconButton>
          </Box>
        </Box>

        {/* Content - Collapsible */}
        <Collapse in={isExpanded}>
          <Box sx={{ px: 2, pb: 2 }}>
            <TextField
              fullWidth
              required
              label="안건 제목"
              placeholder="안건 제목을 입력하세요"
              value={agenda.title}
              onChange={(e) => onChange(index, 'title', e.target.value)}
              onClick={(e) => e.stopPropagation()}
              sx={{ mb: 2 }}
            />

            <TextField
              fullWidth
              label="예상 소요 시간"
              placeholder="예: 30분, 1시간 (선택사항)"
              value={agenda.estimatedTime}
              onChange={(e) =>
                onChange(
                  index,
                  'estimatedTime',
                  e.target.value.replace(/[^0-9]/g, "")
                )
              }
              inputProps={{ inputMode: "numeric", pattern: "[0-9]*" }}
              onClick={(e) => e.stopPropagation()}
            />
          </Box>
        </Collapse>
      </Box>
    </motion.div>
  );
};

export default AgendaItem;
