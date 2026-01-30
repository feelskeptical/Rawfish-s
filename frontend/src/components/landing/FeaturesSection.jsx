import { Box, Container, Typography, Card, CardContent, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { motion } from 'framer-motion';
import { Clipboard, Users, Mic, Clock, FileText, UserPlus } from 'lucide-react';

const FeaturesSection = () => {
  const theme = useTheme();

  const features = [
    {
      icon: Clipboard,
      title: '안건 관리',
      description: '회의 전 안건을 체크리스트로 작성하고, 회의 중 실시간으로 진행 상황을 추적합니다. 방장이 현재 논의 중인 안건을 핀 고정하여 참가자들의 집중도를 높입니다.',
      color: theme.palette.primary.main,
      bgColor: alpha(theme.palette.primary.main, 0.1),
    },
    {
      icon: Users,
      title: '발언 순서 제어',
      description: '참가자가 발언 요청을 하면 자동으로 대기열에 추가됩니다. 방장이 순서대로 발언권을 부여하여 중복 발언을 방지하고 원활한 회의 진행을 돕습니다.',
      color: theme.palette.success.main,
      bgColor: alpha(theme.palette.success.main, 0.1),
    },
    {
      icon: Mic,
      title: '실시간 음성인식',
      description: 'STT 기술로 회의 내용을 실시간으로 텍스트화합니다. 늦게 참여한 사람도 이전 논의 내용을 빠르게 파악할 수 있습니다.',
      color: theme.palette.warning.main,
      bgColor: alpha(theme.palette.warning.main, 0.1),
    },
    {
      icon: Clock,
      title: '타이머 관리',
      description: '전체 회의 시간과 안건별 소요 시간을 실시간으로 추적합니다. 시간 초과 알림으로 회의가 계획대로 진행되도록 관리합니다.',
      color: theme.palette.success.main,
      bgColor: alpha(theme.palette.success.main, 0.1),
    },
    {
      icon: FileText,
      title: '자동 회의록',
      description: '회의 종료 후 AI가 주요 논의 사항과 결정 사항을 자동으로 정리합니다. 회원은 모든 회의 기록을 저장하고 언제든지 다시 확인할 수 있습니다.',
      color: theme.palette.primary.main,
      bgColor: alpha(theme.palette.primary.main, 0.1),
    },
    {
      icon: UserPlus,
      title: '게스트 지원',
      description: '로그인 없이도 회의를 생성하고 참여할 수 있습니다. 회의 링크나 코드만 있으면 누구나 쉽게 접속할 수 있습니다.',
      color: theme.palette.error.main,
      bgColor: alpha(theme.palette.error.main, 0.1),
    },
  ];

  const itemVariants = {
    hidden: { opacity: 0, y: 40, scale: 0.9, rotateX: -15 },
    visible: (index) => ({
      opacity: 1,
      y: 0,
      scale: 1,
      rotateX: 0,
      transition: {
        duration: 0.7,
        delay: index * 0.12,
        ease: [0.25, 0.46, 0.45, 0.94],
      },
    }),
  };

  return (
    <Box
      sx={{
        py: { xs: 8, sm: 12, md: 16 },
        position: "relative",
        "&::before": {
          content: '""',
          position: "absolute",
          top: "10%",
          left: "0",
          right: "0",
          height: "2px",
          background: `linear-gradient(90deg, transparent, ${alpha(theme.palette.primary.main, 0.3)}, transparent)`,
        },
      }}
    >
      <Container maxWidth="lg">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <Typography
            variant="h2"
            sx={{
              textAlign: 'center',
              mb: 2,
              fontSize: { xs: '1.75rem', sm: '2rem', md: '2.5rem' },
              fontWeight: 700,
              color: theme.palette.text.primary,
            }}
          >
            회의 생산성을 높이는 핵심 기능
          </Typography>
          <Typography
            variant="body1"
            sx={{
              textAlign: 'center',
              mb: 8,
              color: theme.palette.text.secondary,
              fontSize: { xs: '0.875rem', sm: '1rem' },
            }}
          >
            안건 중심의 체계적인 회의 진행부터 AI 기반 자동 요약까지
          </Typography>
        </motion.div>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, 1fr)',
              md: 'repeat(3, 1fr)',
            },
            gap: 3,
          }}
        >
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              custom={index}
              variants={itemVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: '-50px' }}
              whileHover={{
                y: -12,
                scale: 1.03,
                rotateY: 5,
                transition: { duration: 0.3, type: "spring", stiffness: 300 }
              }}
            >
              <Card
                sx={{
                  height: '100%',
                  bgcolor: theme.palette.background.card,
                  borderRadius: 4,
                  border: `2px solid ${theme.palette.border.primary}`,
                  transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
                  position: "relative",
                  overflow: "hidden",
                  background: `linear-gradient(135deg, ${alpha(theme.palette.background.card, 1)} 0%, ${alpha(theme.palette.background.default, 1)} 100%)`,
                  "&::before": {
                    content: '""',
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: "4px",
                    background: `linear-gradient(90deg, ${feature.color}, ${alpha(feature.color, 0.5)})`,
                    transform: "scaleX(0)",
                    transformOrigin: "left",
                    transition: "transform 0.4s ease",
                  },
                  '&:hover': {
                    borderColor: feature.color,
                    boxShadow: `0 12px 40px ${alpha(feature.color, 0.25)}, inset 0 1px 0 ${alpha(feature.color, 0.1)}`,
                    transform: "translateY(-4px)",
                    bgcolor: alpha(feature.bgColor, 0.5),
                    "&::before": {
                      transform: "scaleX(1)",
                    },
                  },
                }}
              >
                <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                  <Box
                    sx={{
                      width: 64,
                      height: 64,
                      borderRadius: 3,
                      bgcolor: feature.bgColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      mb: 3,
                      border: `2px solid ${alpha(feature.color, 0.2)}`,
                      boxShadow: `0 4px 12px ${alpha(feature.color, 0.15)}, inset 0 1px 0 ${alpha(feature.color, 0.2)}`,
                      transition: "all 0.3s ease",
                      position: "relative",
                      "&::before": {
                        content: '""',
                        position: "absolute",
                        top: "-2px",
                        left: "-2px",
                        right: "-2px",
                        bottom: "-2px",
                        borderRadius: 3,
                        background: `linear-gradient(135deg, ${feature.color}, transparent)`,
                        opacity: 0,
                        transition: "opacity 0.3s ease",
                        zIndex: -1,
                      },
                      "& .MuiCard-root:hover &": {
                        transform: "scale(1.1) rotate(5deg)",
                        boxShadow: `0 8px 20px ${alpha(feature.color, 0.3)}`,
                        "&::before": {
                          opacity: 0.3,
                        },
                      },
                    }}
                  >
                    <feature.icon size={32} color={feature.color} strokeWidth={2.5} />
                  </Box>
                  <Typography
                    variant="h5"
                    sx={{
                      mb: 2,
                      fontWeight: 600,
                      fontSize: { xs: '1.125rem', sm: '1.25rem' },
                    }}
                  >
                    {feature.title}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      color: theme.palette.text.secondary,
                      lineHeight: 1.7,
                      fontSize: { xs: '0.875rem', sm: '0.9375rem' },
                    }}
                  >
                    {feature.description}
                  </Typography>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </Box>
      </Container>
    </Box>
  );
};

export default FeaturesSection;
