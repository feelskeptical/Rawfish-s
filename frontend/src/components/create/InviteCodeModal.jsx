import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  TextField,
  IconButton,
  Button,
  useTheme,
  Alert,
  InputAdornment,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { Copy, Check, Users, Link as LinkIcon } from "lucide-react";

// CopyButton을 외부로 분리하여 리렌더 방지
const CopyButton = ({ copied, onClick, theme }) => (
  <IconButton
    onClick={onClick}
    size="small"
    sx={{
      color: copied
        ? theme.palette.success.main
        : theme.palette.text.secondary,
      "&:hover": {
        bgcolor: alpha(theme.palette.primary.main, 0.1),
        color: theme.palette.primary.main,
      },
      transition: "color 0.2s",
    }}
  >
    {copied ? <Check size={18} /> : <Copy size={18} />}
  </IconButton>
);

const InviteCodeModal = ({ open, onClose, joinCode, title }) => {
  const theme = useTheme();
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Generate meeting link
  const meetingLink = `${window.location.origin}/join/${joinCode}`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(joinCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch (err) {
      console.error("Failed to copy code:", err);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(meetingLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      console.error("Failed to copy link:", err);
    }
  };


  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      disableScrollLock
      scroll="body"
      PaperProps={{
        sx: {
          borderRadius: 3,
          bgcolor: theme.palette.background.paper,
          border: `1px solid ${theme.palette.border.primary}`,
          mt: -8, // 모달을 살짝 위로 이동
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
            <Users size={24} color={theme.palette.primary.main} />
          </Box>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              회의가 생성되었습니다!
            </Typography>
            <Typography
              variant="body2"
              sx={{ color: theme.palette.text.secondary, mt: 0.5 }}
            >
              {title}
            </Typography>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ pt: 3, pb: 2 }}>
        <Alert
          severity="info"
          sx={{
            mb: 3,
            mt: 1, // 안내 카드와 상단 라인 사이 여백 추가
            bgcolor: alpha(theme.palette.info.main, 0.1),
            border: `1px solid ${alpha(theme.palette.info.main, 0.3)}`,
            "& .MuiAlert-icon": {
              color: theme.palette.info.main,
            },
          }}
        >
          참가자들과 공유할 초대 코드 또는 링크를 복사하세요
        </Alert>

        {/* Join Code Section */}
        <Box sx={{ mb: 3 }}>
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 600,
              mb: 1,
              color: theme.palette.text.primary,
            }}
          >
            초대 코드
          </Typography>
          <TextField
            fullWidth
            value={joinCode}
            InputProps={{
              readOnly: true,
              endAdornment: (
                <InputAdornment position="end">
                  <CopyButton copied={copiedCode} onClick={handleCopyCode} theme={theme} />
                </InputAdornment>
              ),
              sx: {
                fontFamily: "monospace",
                fontSize: "1.2rem",
                fontWeight: 600,
                letterSpacing: 2,
                bgcolor: theme.palette.background.default,
                py: 0.25,
              },
            }}
          />
        </Box>

        {/* Meeting Link Section */}
        <Box>
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 600,
              mb: 1,
              color: theme.palette.text.primary,
            }}
          >
            회의 링크
          </Typography>
          <TextField
            fullWidth
            value={meetingLink}
            InputProps={{
              readOnly: true,
              startAdornment: (
                <InputAdornment position="start">
                  <LinkIcon size={18} style={{ opacity: 0.6 }} />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <CopyButton copied={copiedLink} onClick={handleCopyLink} theme={theme} />
                </InputAdornment>
              ),
              sx: {
                fontSize: "1.2rem",
                bgcolor: theme.palette.background.default,
                py: 0.25,
              },
            }}
          />
        </Box>
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          pb: 3,
          pt: 2,
          borderTop: `1px solid ${theme.palette.border.primary}`,
          justifyContent: "center",
        }}
      >
        <Button
          onClick={onClose}
          variant="contained"
          sx={{
            px: 4,
            bgcolor: theme.palette.primary.main,
            "&:hover": {
              bgcolor: theme.palette.primary.dark,
            },
          }}
        >
          확인
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default InviteCodeModal;
