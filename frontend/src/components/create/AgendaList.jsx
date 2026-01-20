import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { PlusCircle } from 'lucide-react';
import LoadingButton from '../common/LoadingButton';
import AgendaItem from './AgendaItem';

const AgendaList = ({ agendas, onAgendaChange, onAddAgenda, onRemoveAgenda }) => {
  const theme = useTheme();

  return (
    <Box sx={{ mb: 3 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 3,
        }}
      >
        <Typography
          variant="h6"
          sx={{
            fontWeight: 600,
            fontSize: { xs: '1rem', sm: '1.125rem' },
          }}
        >
          안건 목록
        </Typography>
        <Typography
          variant="body2"
          sx={{ color: theme.palette.text.disabled }}
        >
          최소 1개 이상 필요
        </Typography>
      </Box>

      {agendas.map((agenda, index) => (
        <AgendaItem
          key={index}
          agenda={agenda}
          index={index}
          onChange={onAgendaChange}
          onRemove={onRemoveAgenda}
          canRemove={agendas.length > 1}
        />
      ))}

      <LoadingButton
        fullWidth
        variant="outlined"
        startIcon={<PlusCircle size={20} />}
        onClick={onAddAgenda}
        sx={{
          borderColor: theme.palette.border.primary,
          color: theme.palette.text.secondary,
          borderStyle: 'dashed',
          '&:hover': {
            borderColor: theme.palette.primary.main,
            color: theme.palette.primary.main,
            bgcolor: alpha(theme.palette.primary.main, 0.05),
          },
        }}
      >
        안건 추가
      </LoadingButton>
    </Box>
  );
};

export default AgendaList;
