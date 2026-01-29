import { Box, Typography, useTheme } from "@mui/material";
import { Check } from "lucide-react";

const StepIndicatorHorizontal = ({ steps, currentStep }) => {
  const theme = useTheme();

  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        pt: { xs: 4, sm: 5 },
        pb: { xs: 2, sm: 0 },
        px: 2,
        bgcolor: theme.palette.background.default,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          maxWidth: "800px",
          width: "100%",
          justifyContent: "space-between",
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
                display: "flex",
                alignItems: "flex-start",
                flex: 1,
                position: "relative",
                "&:last-child": {
                  flex: "0 0 auto",
                },
              }}
            >
              {/* Step Circle and Label */}
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 1.5,
                  position: "relative",
                  zIndex: 2,
                }}
              >
                {/* Circle */}
                <Box
                  sx={{
                    width: { xs: 40, sm: 48 },
                    height: { xs: 40, sm: 48 },
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    bgcolor:
                      isCompleted || isActive
                        ? theme.palette.primary.main
                        : theme.palette.background.paper,
                    border: `3px solid ${
                      isCompleted || isActive
                        ? theme.palette.primary.main
                        : theme.palette.border.primary
                    }`,
                    color:
                      isCompleted || isActive
                        ? "#fff"
                        : theme.palette.text.disabled,
                    fontWeight: 700,
                    fontSize: { xs: "1rem", sm: "1.125rem" },
                    transition: "all 0.3s ease-in-out",
                    boxShadow: isActive
                      ? `0 0 0 4px rgba(91, 110, 245, 0.15), 0 4px 12px rgba(91, 110, 245, 0.3)`
                      : "none",
                  }}
                >
                  {isCompleted ? (
                    <Check size={24} strokeWidth={3} />
                  ) : (
                    <span>{stepNumber}</span>
                  )}
                </Box>

                {/* Step Label */}
                <Box sx={{ textAlign: "center" }}>
                  <Typography
                    variant="subtitle2"
                    sx={{
                      fontWeight: isActive ? 700 : 600,
                      color: isActive
                        ? theme.palette.primary.main
                        : isCompleted
                          ? theme.palette.text.primary
                          : theme.palette.text.secondary,
                      fontSize: { xs: "0.75rem", sm: "0.875rem" },
                      transition: "color 0.3s",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {step.title}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      display: { xs: "none", sm: "block" },
                      color: theme.palette.text.hint,
                      fontSize: "0.75rem",
                      mt: 0.5,
                    }}
                  >
                    {step.description}
                  </Typography>
                </Box>
              </Box>

              {/* Connector Line */}
              {index < steps.length - 1 && (
                <Box
                  sx={{
                    flex: 1,
                    height: 3,
                    bgcolor:
                      currentStep > stepNumber
                        ? theme.palette.primary.main
                        : theme.palette.border.primary,
                    mx: { xs: 1, sm: 2 },
                    mt: { xs: 2.5, sm: 3 },
                    borderRadius: 1.5,
                    transition: "background-color 0.3s ease-in-out",
                    position: "relative",
                    zIndex: 1,
                  }}
                />
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};

export default StepIndicatorHorizontal;
