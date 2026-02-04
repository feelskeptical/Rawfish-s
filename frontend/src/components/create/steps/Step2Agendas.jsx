import { useState } from 'react';
import { Box, Typography, Button, useTheme, Alert, IconButton } from '@mui/material';
import { Plus, LayoutTemplate } from 'lucide-react';
import { alpha } from '@mui/material/styles';
import AgendaItem from '../AgendaItem';
import AgendaTemplateModal from '../AgendaTemplateModal';

const Step2Agendas = ({ agendas, onAddAgenda, onUpdateAgenda, onDeleteAgenda, onSetAgendas, errors }) => {
  const theme = useTheme();
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const handleSelectTemplate = (templateAgendas) => {
    onSetAgendas(templateAgendas);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 700, fontSize: { xs: '1.75rem', sm: '2.25rem' }, color: theme.palette.text.primary }}>
            안건 목록
          </Typography>
          <Typography variant="body1" sx={{ color: theme.palette.text.secondary, fontSize: '1.05rem' }}>
            회의에서 논의할 안건을 추가해주세요 (선택사항)
          </Typography>
        </Box>
        <IconButton
          onClick={() => setTemplateModalOpen(true)}
          sx={{
            mt: 0.5,
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            color: theme.palette.primary.main,
            '&:hover': {
              bgcolor: alpha(theme.palette.primary.main, 0.15),
            },
          }}
        >
          <LayoutTemplate size={20} />
        </IconButton>
      </Box>

      {agendas.length > 0 && (
        <Box 
          sx={{ 
            borderRadius: 2,
            border: `1px solid ${theme.palette.border.primary}`,
            bgcolor: theme.palette.background.paper,
            overflow: 'hidden',
          }}
        >
          {agendas.map((agenda, index) => (
            <AgendaItem
              key={agenda.id}
              index={index}
              agenda={agenda}
              onChange={onUpdateAgenda}
              onRemove={onDeleteAgenda}
              canRemove={true}
              isLast={index === agendas.length - 1}
            />
          ))}
        </Box>
      )}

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
            bgcolor: theme.palette.action.hover,
          },
        }}
      >
        안건 추가
      </Button>

      {/* Template Modal */}
      <AgendaTemplateModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        onSelectTemplate={handleSelectTemplate}
      />
    </Box>
  );
};

export default Step2Agendas;
