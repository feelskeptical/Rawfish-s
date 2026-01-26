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
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { Copy, Check, Users, Link as LinkIcon } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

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
            <Users size={24} color={theme.palette.primary.main} />
          </Box>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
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
            variant="subtitle2"
            sx={{
              fontWeight: 600,
              mb: 1,
              color: theme.palette.text.primary,
            }}
          >
            초대 코드
          </Typography>
          <Box sx={{ display: "flex", gap: 1 }}>
            <TextField
              fullWidth
              value={joinCode}
              InputProps={{
                readOnly: true,
                sx: {
                  fontFamily: "monospace",
                  fontSize: "1.1rem",
                  fontWeight: 600,
                  letterSpacing: 2,
                  bgcolor: theme.palette.background.default,
                },
              }}
            />
            <IconButton
              onClick={handleCopyCode}
              sx={{
                bgcolor: copiedCode
                  ? alpha(theme.palette.success.main, 0.15)
                  : alpha(theme.palette.primary.main, 0.1),
                color: copiedCode
                  ? theme.palette.success.main
                  : theme.palette.primary.main,
                "&:hover": {
                  bgcolor: copiedCode
                    ? alpha(theme.palette.success.main, 0.2)
                    : alpha(theme.palette.primary.main, 0.15),
                },
                transition: "all 0.2s",
              }}
            >
              <AnimatePresence mode="wait">
                {copiedCode ? (
                  <motion.div
                    key="check"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                  >
                    <Check size={20} />
                  </motion.div>
                ) : (
                  <motion.div
                    key="copy"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                  >
                    <Copy size={20} />
                  </motion.div>
                )}
              </AnimatePresence>
            </IconButton>
          </Box>
        </Box>

        {/* Meeting Link Section */}
        <Box>
          <Typography
            variant="subtitle2"
            sx={{
              fontWeight: 600,
              mb: 1,
              color: theme.palette.text.primary,
            }}
          >
            회의 링크
          </Typography>
          <Box sx={{ display: "flex", gap: 1 }}>
            <TextField
              fullWidth
              value={meetingLink}
              InputProps={{
                readOnly: true,
                startAdornment: (
                  <LinkIcon
                    size={18}
                    style={{ marginRight: 8, opacity: 0.6 }}
                  />
                ),
                sx: {
                  fontSize: "0.9rem",
                  bgcolor: theme.palette.background.default,
                },
              }}
            />
            <IconButton
              onClick={handleCopyLink}
              sx={{
                bgcolor: copiedLink
                  ? alpha(theme.palette.success.main, 0.15)
                  : alpha(theme.palette.primary.main, 0.1),
                color: copiedLink
                  ? theme.palette.success.main
                  : theme.palette.primary.main,
                "&:hover": {
                  bgcolor: copiedLink
                    ? alpha(theme.palette.success.main, 0.2)
                    : alpha(theme.palette.primary.main, 0.15),
                },
                transition: "all 0.2s",
              }}
            >
              <AnimatePresence mode="wait">
                {copiedLink ? (
                  <motion.div
                    key="check"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                  >
                    <Check size={20} />
                  </motion.div>
                ) : (
                  <motion.div
                    key="copy"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                  >
                    <Copy size={20} />
                  </motion.div>
                )}
              </AnimatePresence>
            </IconButton>
          </Box>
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
