import { Box, Typography, Button, useTheme, Alert } from '@mui/material';
import { Plus } from 'lucide-react';
import AgendaItem from '../AgendaItem';

const Step2Agendas = ({ agendas, onAddAgenda, onUpdateAgenda, onDeleteAgenda, errors }) => {
  const theme = useTheme();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 700, fontSize: { xs: '1.75rem', sm: '2.25rem' }, color: theme.palette.text.primary }}>
          안건 목록
        </Typography>
        <Typography variant="body1" sx={{ color: theme.palette.text.secondary, fontSize: '1.05rem' }}>
          회의에서 논의할 안건을 추가해주세요 (최소 1개)
        </Typography>
      </Box>

      {errors.agendas && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errors.agendas}
        </Alert>
      )}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {agendas.map((agenda, index) => (
          <AgendaItem
            key={agenda.id}
            index={index}
            agenda={agenda}
            onChange={onUpdateAgenda}
            onRemove={onDeleteAgenda}
            canRemove={agendas.length > 1}
          />
        ))}
      </Box>

      <Button
        variant="outlined"
        startIcon={<Plus size={20} />}
        onClick={onAddAgenda}
        sx={{
          py: 1.5,
          borderColor: theme.palette.border.primary,
          color: theme.palette.text.primary,
          '&:hover': {
            borderColor: theme.palette.primary.main,
            bgcolor: theme.palette.primary.lighter,
          },
        }}
      >
        안건 추가
      </Button>
    </Box>
  );
};

export default Step2Agendas;
