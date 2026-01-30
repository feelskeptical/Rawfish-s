import { Box, TextField, Typography, useTheme } from '@mui/material';

const Step1BasicInfo = ({ formData, onChange, errors }) => {
  const theme = useTheme();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 700, fontSize: { xs: '1.75rem', sm: '2.25rem' }, color: theme.palette.text.primary }}>
          회의 기본 정보
        </Typography>
        <Typography variant="body1" sx={{ color: theme.palette.text.secondary, fontSize: '1.05rem' }}>
          회의 제목과 설명을 입력해주세요
        </Typography>
      </Box>

      <TextField
        fullWidth
        label="회의 제목"
        name="title"
        value={formData.title}
        onChange={onChange}
        placeholder="예: 프로젝트 킥오프 회의"
        required
        error={!!errors.title}
        helperText={errors.title}
        sx={{
          '& .MuiOutlinedInput-root': {
            bgcolor: theme.palette.background.elevated,
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: theme.palette.primary.light,
            },
          },
        }}
      />

      <TextField
        fullWidth
        label="회의 설명"
        name="description"
        value={formData.description}
        onChange={onChange}
        placeholder="회의 목적과 주요 내용을 간략히 작성해주세요"
        multiline
        rows={4}
        required
        error={!!errors.description}
        helperText={errors.description}
        sx={{
          '& .MuiOutlinedInput-root': {
            bgcolor: theme.palette.background.elevated,
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: theme.palette.primary.light,
            },
          },
        }}
      />
    </Box>
  );
};

export default Step1BasicInfo;
