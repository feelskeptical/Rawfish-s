import { useState } from 'react';
import { Box, Typography, useTheme, IconButton } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { PlusCircle, LayoutTemplate } from 'lucide-react';
import LoadingButton from '../common/LoadingButton';
import AgendaItem from './AgendaItem';
import AgendaTemplateModal from './AgendaTemplateModal';

const AgendaList = ({ agendas, onAgendaChange, onAddAgenda, onRemoveAgenda, onSetAgendas }) => {
  const theme = useTheme();
  const [expandedIndex, setExpandedIndex] = useState(0);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const handleAddAgenda = () => {
    onAddAgenda();
    // 새로 추가된 안건 (마지막 인덱스)를 펼침
    setExpandedIndex(agendas.length);
  };

  const handleToggle = (index) => {
    setExpandedIndex(expandedIndex === index ? -1 : index);
  };

  const handleSelectTemplate = (templateAgendas) => {
    // 안건 상태를 한 번에 교체
    onSetAgendas(templateAgendas);
    // 첫 번째 안건 펼침
    setExpandedIndex(0);
  };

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
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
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
            선택사항
          </Typography>
        </Box>
        <IconButton
          onClick={() => setTemplateModalOpen(true)}
          sx={{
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

      {agendas.length > 0 && agendas.map((agenda, index) => (
        <AgendaItem
          key={index}
          agenda={agenda}
          index={index}
          onChange={onAgendaChange}
          onRemove={onRemoveAgenda}
          canRemove={true}
          isExpanded={expandedIndex === index}
          onToggle={() => handleToggle(index)}
        />
      ))}

      <LoadingButton
        fullWidth
        variant="outlined"
        startIcon={<PlusCircle size={20} />}
        onClick={handleAddAgenda}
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

      {/* Template Modal */}
      <AgendaTemplateModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        onSelectTemplate={handleSelectTemplate}
      />
    </Box>
  );
};

export default AgendaList;
