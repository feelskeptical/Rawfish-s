import { TextField, useTheme } from '@mui/material';

const MeetingBasicInfoForm = ({ title, description, onTitleChange, onDescriptionChange }) => {
  const theme = useTheme();

  return (
    <>
      <TextField
        fullWidth
        required
        label="회의 제목"
        placeholder="회의 제목을 입력하세요"
        value={title}
        onChange={onTitleChange}
        sx={{
          mb: 3,
          '& .MuiOutlinedInput-root': {
            bgcolor: theme.palette.background.paper,
          },
        }}
      />

      <TextField
        fullWidth
        multiline
        rows={3}
        label="회의 설명"
        placeholder="회의에 대한 간단한 설명을 입력하세요"
        value={description}
        onChange={onDescriptionChange}
        required
        sx={{
          mb: 3,
          '& .MuiOutlinedInput-root': {
            bgcolor: theme.palette.background.paper,
          },
        }}
      />
    </>
  );
};

export default MeetingBasicInfoForm;
