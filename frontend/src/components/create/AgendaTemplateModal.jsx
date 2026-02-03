import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  useTheme,
  Card,
  CardContent,
  CardActionArea,
  Chip,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { FileText, CheckCircle2, LayoutTemplate } from "lucide-react";

const TEMPLATES = [
  {
    id: "general",
    name: "일반 회의",
    icon: FileText,
    description: "기본적인 회의 안건 템플릿",
    agendas: [
      { title: "회의 목적 및 목표 공유", estimatedTime: "5분" },
      { title: "주요 논의 사항", estimatedTime: "20분" },
      { title: "결정 사항 정리", estimatedTime: "10분" },
      { title: "다음 회의 일정 및 TODO", estimatedTime: "5분" },
    ],
  },
  {
    id: "sprint",
    name: "스프린트 계획",
    icon: LayoutTemplate,
    description: "스프린트 계획 회의 템플릿",
    agendas: [
      { title: "지난 스프린트 리뷰", estimatedTime: "15분" },
      { title: "이번 스프린트 목표 설정", estimatedTime: "10분" },
      { title: "백로그 우선순위 검토", estimatedTime: "20분" },
      { title: "태스크 분배 및 추정", estimatedTime: "25분" },
      { title: "리스크 및 장애물 논의", estimatedTime: "10분" },
    ],
  },
  {
    id: "retrospective",
    name: "회고",
    icon: CheckCircle2,
    description: "팀 회고 회의 템플릿",
    agendas: [
      { title: "잘했던 점 (Keep)", estimatedTime: "15분" },
      { title: "개선할 점 (Problem)", estimatedTime: "15분" },
      { title: "시도해볼 점 (Try)", estimatedTime: "15분" },
      { title: "액션 아이템 정리", estimatedTime: "15분" },
    ],
  },
  {
    id: "brainstorm",
    name: "브레인스토밍",
    description: "아이디어 회의 템플릿",
    icon: FileText,
    agendas: [
      { title: "문제 정의 및 목표 설정", estimatedTime: "10분" },
      { title: "자유 아이디어 제안", estimatedTime: "20분" },
      { title: "아이디어 그룹화 및 정리", estimatedTime: "15분" },
      { title: "우선순위 투표 및 선정", estimatedTime: "15분" },
    ],
  },
];

const AgendaTemplateModal = ({ open, onClose, onSelectTemplate }) => {
  const theme = useTheme();

  const handleSelect = (template) => {
    onSelectTemplate(template.agendas);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      disableScrollLock
      PaperProps={{
        sx: {
          borderRadius: 3,
          bgcolor: theme.palette.background.paper,
          border: `1px solid ${theme.palette.border.primary}`,
        },
      }}
    >
      <DialogTitle
        sx={{
          pb: 2,
          borderBottom: `1px solid ${theme.palette.border.primary}`,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <LayoutTemplate size={24} color={theme.palette.primary.main} />
          </Box>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              안건 템플릿 선택
            </Typography>
            <Typography
              variant="body2"
              sx={{ color: theme.palette.text.secondary, mt: 0.5 }}
            >
              미리 준비된 템플릿을 선택하여 빠르게 시작하세요
            </Typography>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ pt: 3, pb: 2 }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            gap: 2,
          }}
        >
          {TEMPLATES.map((template) => {
            const Icon = template.icon;
            return (
              <Card
                key={template.id}
                sx={{
                  border: `1px solid ${theme.palette.border.primary}`,
                  boxShadow: "none",
                  transition: "all 0.2s",
                  "&:hover": {
                    borderColor: theme.palette.primary.main,
                    boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.15)}`,
                  },
                }}
              >
                <CardActionArea onClick={() => handleSelect(template)}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5 }}>
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 1.5,
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon size={20} color={theme.palette.primary.main} />
                      </Box>
                      <Typography variant="h6" sx={{ fontWeight: 600, fontSize: "1rem" }}>
                        {template.name}
                      </Typography>
                    </Box>

                    <Typography
                      variant="body2"
                      sx={{ color: theme.palette.text.secondary, mb: 2 }}
                    >
                      {template.description}
                    </Typography>

                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                      <Chip
                        label={`${template.agendas.length}개 안건`}
                        size="small"
                        sx={{
                          height: 24,
                          fontSize: "0.75rem",
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          color: theme.palette.primary.main,
                        }}
                      />
                    </Box>
                  </CardContent>
                </CardActionArea>
              </Card>
            );
          })}
        </Box>
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          pb: 3,
          pt: 2,
          borderTop: `1px solid ${theme.palette.border.primary}`,
        }}
      >
        <Button
          onClick={onClose}
          sx={{
            color: theme.palette.text.secondary,
            "&:hover": {
              bgcolor: theme.palette.action.hover,
            },
          }}
        >
          취소
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AgendaTemplateModal;
