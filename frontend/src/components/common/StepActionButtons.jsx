import { Box, Button, useTheme } from "@mui/material";
import { ArrowLeft, ArrowRight } from "lucide-react";
import LoadingButton from "./LoadingButton";

const StepActionButtons = ({
  currentStep,
  totalSteps,
  onBack,
  onNext,
  onSubmit,
  loading = false,
  nextLoading = false,
  nextDisabled = false,
  submitDisabled = false,
  submitIcon: SubmitIcon,
  submitLabel = "완료",
  backLabel,
  nextLabel = "다음",
}) => {
  const theme = useTheme();
  const isLastStep = currentStep >= totalSteps;
  const defaultBackLabel = currentStep === 1 ? "취소" : "이전";

  return (
    <Box
      sx={{
        display: "flex",
        gap: 2,
        mt: 4,
        pt: 3,
        borderTop: `1px solid ${theme.palette.border.primary}`,
      }}
    >
      <Button
        variant="outlined"
        onClick={onBack}
        startIcon={<ArrowLeft size={20} />}
        sx={{
          flex: 1,
          py: 1.5,
          borderColor: theme.palette.border.primary,
          color: theme.palette.text.primary,
          "&:hover": {
            borderColor: theme.palette.primary.main,
            bgcolor: `rgba(${parseInt(theme.palette.primary.main.slice(1, 3), 16)}, ${parseInt(theme.palette.primary.main.slice(3, 5), 16)}, ${parseInt(theme.palette.primary.main.slice(5, 7), 16)}, 0.05)`,
          },
        }}
      >
        {backLabel || defaultBackLabel}
      </Button>

      {!isLastStep ? (
        <LoadingButton
          variant="contained"
          onClick={onNext}
          loading={nextLoading}
          disabled={nextDisabled || nextLoading}
          endIcon={<ArrowRight size={20} />}
          sx={{
            flex: 1,
            py: 1.5,
            bgcolor: theme.palette.primary.main,
            "&:hover": {
              bgcolor: theme.palette.primary.dark,
            },
          }}
        >
          {nextLabel}
        </LoadingButton>
      ) : (
        <LoadingButton
          variant="contained"
          onClick={onSubmit}
          loading={loading}
          disabled={submitDisabled || loading}
          endIcon={SubmitIcon ? <SubmitIcon size={20} /> : null}
          sx={{
            flex: 1,
            py: 1.5,
            bgcolor: theme.palette.primary.main,
            "&:hover": {
              bgcolor: theme.palette.primary.dark,
            },
          }}
        >
          {submitLabel}
        </LoadingButton>
      )}
    </Box>
  );
};

export default StepActionButtons;
