import { useState, useEffect } from "react";
import { useNavigate, Link as RouterLink, useSearchParams } from "react-router-dom";
import { useSetRecoilState } from "recoil";
import { Stack, Link, Box, Alert } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import AuthLayout from "../../components/auth/AuthLayout";
import FormField from "../../components/auth/FormField";
import FormError from "../../components/auth/FormError";
import GuestNotice from "../../components/auth/GuestNotice";
import LoadingButton from "../../components/common/LoadingButton";
import { authService } from "../../services/authService";
import { authState } from "../../store/authState";
import { setTokens, clearTokens } from "../../utils/authUtils";

const LoginPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const setAuth = useSetRecoilState(authState);

  const [formData, setFormData] = useState({
    username: "",
    password: "",
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState("");

  // 세션 만료로 리다이렉트된 경우 메시지 표시
  useEffect(() => {
    if (searchParams.get("expired") === "true") {
      setSessionExpiredMsg("세션이 만료되었습니다. 다시 로그인해주세요.");
      // URL에서 쿼리 파라미터 제거 (새로고침 시 메시지 안 뜨게)
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const validateForm = () => {
    const newErrors = {};

    if (!formData.username.trim()) {
      newErrors.username = "아이디를 입력해주세요";
    }

    if (!formData.password) {
      newErrors.password = "비밀번호를 입력해주세요";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear error for this field
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (serverError) setServerError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setLoading(true);
    setServerError("");

    try {
      // 이전 세션 데이터 정리 후 로그인
      clearTokens();
      sessionStorage.clear();

      const response = await authService.login(formData);
      setTokens(response.accessToken);

      // 버그 수정: HomePage에서 user 정보 필요
      localStorage.setItem("user", JSON.stringify(response.user));

      setAuth({
        isAuthenticated: true,
        user: response.user,
        loading: false,
      });
      navigate("/");
    } catch (error) {
      const status = error.response?.status;
      if (status === 401) {
        setServerError("아이디 또는 비밀번호가 올바르지 않습니다.");
      } else {
        setServerError("로그인에 실패했습니다. 잠시 후 다시 시도해주세요.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="로그인"
      subtitle="회의 관리 플랫폼에 오신 것을 환영합니다"
    >
      <Box component="form" onSubmit={handleSubmit}>
        <Stack spacing={2.5}>
          {sessionExpiredMsg && (
            <Alert
              severity="warning"
              onClose={() => setSessionExpiredMsg("")}
              sx={{ color: "#fff", "& .MuiAlert-icon": { color: "#fff" } }}
            >
              {sessionExpiredMsg}
            </Alert>
          )}
          <FormError message={serverError} />

          <FormField
            name="username"
            label="아이디"
            value={formData.username}
            onChange={handleChange}
            error={!!errors.username}
            helperText={errors.username}
            autoFocus
          />

          <FormField
            name="password"
            label="비밀번호"
            type="password"
            value={formData.password}
            onChange={handleChange}
            error={!!errors.password}
            helperText={errors.password}
          />

          <LoadingButton
            fullWidth
            type="submit"
            variant="contained"
            loading={loading}
            sx={{
              bgcolor: theme.palette.primary.main,
              color: theme.palette.primary.contrastText,
              py: 1.5,
              fontSize: "1rem",
              fontWeight: 600,
              "&:hover": {
                bgcolor: theme.palette.primary.dark,
              },
            }}
          >
            로그인
          </LoadingButton>

          <GuestNotice />

          <Box sx={{ textAlign: "center", pt: 1 }}>
            <Link
              component={RouterLink}
              to="/signup"
              sx={{
                color: theme.palette.primary.main,
                textDecoration: "none",
                fontSize: "0.9rem",
                "&:hover": {
                  textDecoration: "underline",
                },
              }}
            >
              계정이 없으신가요? 회원가입
            </Link>
          </Box>
        </Stack>
      </Box>
    </AuthLayout>
  );
};

export default LoginPage;
