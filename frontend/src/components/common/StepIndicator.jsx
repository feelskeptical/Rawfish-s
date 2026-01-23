import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Check } from 'lucide-react';

const StepIndicator = ({ steps, currentStep }) => {
  const theme = useTheme();

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        py: 4,
        px: { xs: 2, sm: 3 },
        minWidth: { xs: '100%', md: 280 },
        bgcolor: alpha(theme.palette.primary.main, 0.02),
        borderRight: { md: `1px solid ${alpha(theme.palette.border.primary, 0.5)}` },
        borderBottom: { xs: `1px solid ${alpha(theme.palette.border.primary, 0.5)}`, md: 'none' },
      }}
    >
      {steps.map((step, index) => {
        const stepNumber = index + 1;
        const isActive = currentStep === stepNumber;
        const isCompleted = currentStep > stepNumber;

        return (
          <Box
            key={step.id}
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 2,
              position: 'relative',
            }}
          >
            {/* Connector Line */}
            {index < steps.length - 1 && (
              <Box
                sx={{
                  position: 'absolute',
                  left: 15,
                  top: 32,
                  width: 2,
                  height: 'calc(100% + 12px)',
                  bgcolor: isCompleted
                    ? theme.palette.primary.main
                    : theme.palette.border.primary,
                  transition: 'background-color 0.3s',
                }}
              />
            )}

            {/* Step Number / Check Icon */}
            <Box
              sx={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                bgcolor: isCompleted
                  ? theme.palette.primary.main
                  : isActive
                  ? theme.palette.primary.main
                  : theme.palette.background.default,
                border: `2px solid ${
                  isCompleted || isActive
                    ? theme.palette.primary.main
                    : theme.palette.border.primary
                }`,
                color: isCompleted || isActive ? '#fff' : theme.palette.text.secondary,
                fontWeight: 700,
                fontSize: '0.875rem',
                transition: 'all 0.3s',
                position: 'relative',
                zIndex: 1,
              }}
            >
              {isCompleted ? (
                <Check size={18} strokeWidth={3} />
              ) : (
                <span>{stepNumber}</span>
              )}
            </Box>

            {/* Step Info */}
            <Box sx={{ flex: 1, pt: 0.5 }}>
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: isActive ? 700 : 600,
                  color: isActive
                    ? theme.palette.primary.main
                    : isCompleted
                    ? theme.palette.text.primary
                    : theme.palette.text.secondary,
                  mb: 0.5,
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  transition: 'color 0.3s',
                }}
              >
                {step.title}
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  color: theme.palette.text.secondary,
                  fontSize: { xs: '0.75rem', sm: '0.875rem' },
                  lineHeight: 1.5,
                }}
              >
                {step.description}
              </Typography>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};

export default StepIndicator;
