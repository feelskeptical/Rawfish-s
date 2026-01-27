import React, { useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Box,
  Stack,
  Typography,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Menu,
  MenuItem,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import {
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Edit3,
  Trash2,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

// 드래그 가능한 안건 아이템 컴포넌트
const SortableAgendaItem = ({ id, children }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <Box ref={setNodeRef} style={style} {...attributes} {...listeners}>
      {children}
    </Box>
  );
};

const AgendaPanel = ({
  agendas,
  onAgendaAdd,
  onAgendaEdit,
  onAgendaRemove,
  onAgendaCheck,
  onAgendaReorder,
  isOpen,
  onToggle,
}) => {
  const theme = useTheme();

  // DnD 센서 설정
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      const oldIndex = agendas.findIndex((a) => a.id === active.id);
      const newIndex = agendas.findIndex((a) => a.id === over.id);
      const reordered = arrayMove(agendas, oldIndex, newIndex);
      onAgendaReorder?.(reordered);
    }
  };

  // 수정 다이얼로그 상태
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingAgenda, setEditingAgenda] = useState(null);
  const [editTitle, setEditTitle] = useState("");

  // 케밥 메뉴 상태
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuAgenda, setMenuAgenda] = useState(null);

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setMenuAgenda(null);
  };

  const handleEditClick = (agenda) => {
    setEditingAgenda(agenda);
    setEditTitle(agenda.title);
    setEditDialogOpen(true);
  };

  const handleEditConfirm = () => {
    if (editingAgenda && editTitle.trim()) {
      onAgendaEdit?.({ ...editingAgenda, title: editTitle.trim() });
    }
    setEditDialogOpen(false);
    setEditingAgenda(null);
    setEditTitle("");
  };

  const handleEditCancel = () => {
    setEditDialogOpen(false);
    setEditingAgenda(null);
    setEditTitle("");
  };

  const getStatusIcon = (status) => {
    if (status === "completed") {
      return (
        <CheckCircle2
          size={20}
          color={theme.palette.primary.main}
          fill={alpha(theme.palette.primary.main, 0.2)}
        />
      );
    }
    if (status === "current") {
      return (
        <Box sx={{ position: "relative", width: 20, height: 20 }}>
          <Box
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              borderRadius: "50%",
              border: `2px solid ${theme.palette.primary.main}`,
              animation: "pulse 2s infinite",
              "@keyframes pulse": {
                "0%": { boxShadow: `0 0 0 0 ${alpha(theme.palette.primary.main, 0.4)}` },
                "70%": { boxShadow: `0 0 0 6px rgba(0, 0, 0, 0)` },
                "100%": { boxShadow: `0 0 0 0 rgba(0, 0, 0, 0)` },
              },
            }}
          />
          <Box
            sx={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: 10,
              height: 10,
              borderRadius: "50%",
              bgcolor: "white",
            }}
          />
        </Box>
      );
    }
    return <Circle size={20} color={theme.palette.text.hint} />;
  };

  const getStatusStyle = (status) => {
    if (status === "current") {
      return {
        bgcolor: alpha(theme.palette.primary.main, 0.1),
        border: `1px solid ${theme.palette.primary.main}`,
        boxShadow: `0 0 20px ${alpha(theme.palette.primary.main, 0.1)}`,
      };
    }
    if (status === "completed") {
      return {
        bgcolor: alpha(theme.palette.primary.main, 0.05),
        border: `1px solid ${alpha(theme.palette.primary.main, 0.3)}`,
      };
    }
    return {
      bgcolor: theme.palette.background.paper,
      border: `1px solid ${theme.palette.border.primary}`,
    };
  };

  // 닫힌 상태 (Collapsed)
  if (!isOpen) {
    return (
      <Box
        sx={{
          width: "64px",
          bgcolor: theme.palette.background.elevated,
          borderRight: `1px solid ${theme.palette.border.primary}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          py: 2,
          transition: "width 0.3s ease",
        }}
      >
        {/* 펼치기 버튼 */}
        <Stack
          onClick={onToggle}
          sx={{
            cursor: "pointer",
            alignItems: "center",
            mb: 3,
            p: 1,
            borderRadius: "12px",
            transition: "all 0.2s",
            "&:hover": {
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              "& .icon": { color: theme.palette.primary.main },
              "& .text": { color: theme.palette.primary.main },
            },
          }}
        >
          <PanelLeftOpen
            size={22}
            className="icon"
            style={{ color: theme.palette.text.disabled, transition: "color 0.2s" }}
          />
          <Typography
            className="text"
            sx={{
              fontSize: "10px",
              fontWeight: 600,
              color: theme.palette.text.hint,
              mt: 0.5,
              letterSpacing: "0.5px",
              transition: "color 0.2s",
            }}
          >
            열기
          </Typography>
        </Stack>

        {/* 미니 상태 표시기 */}
        <Stack spacing={1.5} alignItems="center">
          {agendas.map((agenda) => (
            <Tooltip key={agenda.id} title={agenda.title} placement="right">
              <Box
                sx={{
                  cursor: "pointer",
                  p: 0.5,
                  borderRadius: "8px",
                  transition: "all 0.2s",
                  "&:hover": {
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                  },
                }}
                onClick={onToggle}
              >
                {getStatusIcon(agenda.status)}
              </Box>
            </Tooltip>
          ))}
        </Stack>
      </Box>
    );
  }

  // 열린 상태 (Expanded)
  return (
    <>
      <Box
        sx={{
          width: "280px",
          flexShrink: 0,
          bgcolor: theme.palette.background.elevated,
          borderRight: `1px solid ${theme.palette.border.primary}`,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          transition: "width 0.3s ease",
        }}
      >
        {/* 헤더 */}
        <Box
          sx={{
            p: 2.5,
            borderBottom: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Typography variant="subtitle1" fontWeight={600}>
              안건 목록
            </Typography>
            <Stack
              onClick={onToggle}
              sx={{
                cursor: "pointer",
                p: 0.5,
                borderRadius: 1,
                color: theme.palette.text.secondary,
                "&:hover": {
                  bgcolor: theme.palette.action.hover,
                  color: theme.palette.text.primary,
                },
              }}
            >
              <PanelLeftClose size={20} />
            </Stack>
          </Stack>

          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{ mt: 2 }}
          >
            <Typography variant="body2" color="text.secondary">
              {agendas.filter((a) => a.status === "completed").length} /{" "}
              {agendas.length} 완료
            </Typography>
            <IconButton
              size="small"
              onClick={onAgendaAdd}
              sx={{
                width: 28,
                height: 28,
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                border: `1px solid ${alpha(theme.palette.primary.main, 0.3)}`,
                color: theme.palette.primary.main,
                "&:hover": {
                  bgcolor: alpha(theme.palette.primary.main, 0.2),
                },
              }}
            >
              <Plus size={16} />
            </IconButton>
          </Stack>
        </Box>

        {/* 안건 리스트 */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={agendas.map((a) => a.id)}
            strategy={verticalListSortingStrategy}
          >
            <Stack
              spacing={1.5}
              sx={{
                flex: 1,
                overflow: "auto",
                p: 2,
                "&::-webkit-scrollbar": {
                  width: "6px",
                },
                "&::-webkit-scrollbar-track": {
                  background: "transparent",
                },
                "&::-webkit-scrollbar-thumb": {
                  background: "#374151",
                  borderRadius: "3px",
                },
              }}
            >
              {agendas.map((agenda) => (
                <SortableAgendaItem key={agenda.id} id={agenda.id}>
                  <Box
                    sx={{
                      ...getStatusStyle(agenda.status),
                      borderRadius: "12px",
                      p: 2,
                      transition: "all 0.2s",
                      cursor: "pointer",
                      "&:hover": {
                        bgcolor:
                          agenda.status === "current"
                            ? alpha(theme.palette.primary.main, 0.15)
                            : "rgba(30, 41, 59, 0.5)",
                        "& .edit-button": {
                          opacity: 1,
                        },
                      },
                    }}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="flex-start">
                      <Box
                        sx={{
                          pt: 0.25,
                          flexShrink: 0,
                          cursor: "pointer",
                          "&:hover": { opacity: 0.7 },
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          const isCompleted = agenda.status === "completed";
                          onAgendaCheck?.(agenda.id, !isCompleted);
                        }}
                      >
                        {getStatusIcon(agenda.status)}
                      </Box>
                      <Stack flex={1} spacing={0.75}>
                        <Typography
                          sx={{
                            fontSize: "14px",
                            fontWeight: agenda.status === "current" ? 600 : 500,
                            color:
                              agenda.status === "current"
                                ? theme.palette.primary.main
                                : agenda.status === "completed"
                                  ? theme.palette.text.secondary
                                  : "#e5e7eb",
                            lineHeight: 1.4,
                          }}
                        >
                          {agenda.title}
                        </Typography>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Clock size={12} color={theme.palette.text.hint} />
                          <Typography
                            sx={{ fontSize: "12px", color: theme.palette.text.hint }}
                          >
                            {agenda.duration}
                          </Typography>
                        </Stack>
                      </Stack>
                      <IconButton
                        className="edit-button"
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuAnchor(e.currentTarget);
                          setMenuAgenda(agenda);
                        }}
                        sx={{
                          width: 24,
                          height: 24,
                          opacity: 0,
                          transition: "opacity 0.2s",
                          color: theme.palette.text.hint,
                          "&:hover": {
                            color: theme.palette.primary.main,
                            bgcolor: alpha(theme.palette.primary.main, 0.1),
                          },
                        }}
                      >
                        <MoreVertical size={14} />
                      </IconButton>
                    </Stack>
                  </Box>
                </SortableAgendaItem>
              ))}
            </Stack>
          </SortableContext>
        </DndContext>
      </Box>

      {/* 수정 다이얼로그 */}
      <Dialog
        open={editDialogOpen}
        onClose={handleEditCancel}
        PaperProps={{
          sx: {
            bgcolor: theme.palette.background.paper,
            borderRadius: 3,
            minWidth: 360,
          },
        }}
      >
        <DialogTitle sx={{ color: theme.palette.text.primary }}>
          안건 수정
        </DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            label="안건 제목"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleEditConfirm();
              }
            }}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleEditCancel} color="inherit">
            취소
          </Button>
          <Button
            onClick={handleEditConfirm}
            variant="contained"
            disabled={!editTitle.trim()}
          >
            저장
          </Button>
        </DialogActions>
      </Dialog>

      {/* 케밥 메뉴 */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
        PaperProps={{
          sx: {
            bgcolor: theme.palette.background.paper,
            borderRadius: 2,
            minWidth: 120,
          },
        }}
      >
        <MenuItem
          onClick={() => {
            handleMenuClose();
            if (menuAgenda) handleEditClick(menuAgenda);
          }}
          sx={{ gap: 1, color: theme.palette.text.primary }}
        >
          <Edit3 size={16} />
          수정
        </MenuItem>
        <MenuItem
          onClick={() => {
            handleMenuClose();
            if (menuAgenda) onAgendaRemove?.(menuAgenda.id);
          }}
          sx={{ gap: 1, color: theme.palette.error.main }}
        >
          <Trash2 size={16} />
          삭제
        </MenuItem>
      </Menu>
    </>
  );
};

export default AgendaPanel;