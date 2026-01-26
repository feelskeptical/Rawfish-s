/* eslint-disable no-unused-vars */
import { useState, useCallback, useEffect, useRef } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import { Stack, Link, Box } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { CheckCircle, XCircle } from "lucide-react";
import AuthLayout from "../../components/auth/AuthLayout";
import FormField from "../../components/auth/FormField";
import FormError from "../../components/auth/FormError";
import LoadingButton from "../../components/common/LoadingButton";
import { authService } from "../../services/authService";

// Debounce hook (useRef 기반으로 안정화)
const useDebounce = (callback, delay) => {
  const callbackRef = useRef(callback);
  const timeoutRef = useRef(null);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return useCallback(
    (...args) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        callbackRef.current(...args);
      }, delay);
    },
    [delay],
  );
};

const SignupPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    username: "",
    password: "",
    passwordConfirm: "",
    name: "",
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [usernameCheck, setUsernameCheck] = useState({
    status: null, // "success" | "error" | null
    message: "",
  });
  const [checkingUsername, setCheckingUsername] = useState(false);

  const validateUsername = (username) => {
    if (!username.trim()) return "아이디를 입력해주세요";
    if (username.length < 4 || username.length > 20)
      return "아이디는 4-20자여야 합니다";
    if (!/^[a-zA-Z0-9]+$/.test(username))
      return "아이디는 영문과 숫자만 사용 가능합니다";
    return null;
  };

  const validatePassword = (password) => {
    if (!password) return "비밀번호를 입력해주세요";
    if (password.length < 8) return "비밀번호는 최소 8자 이상이어야 합니다";
    if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]+$/.test(password)) {
      return "비밀번호는 영문과 숫자를 조합해야 합니다";
    }
    return null;
  };

  const checkUsernameDuplicate = async (username) => {
    const trimmed = username.trim();
    const error = validateUsername(trimmed);

    if (error) {
      setUsernameCheck({ status: "error", message: error });
      return;
    }

    setCheckingUsername(true);

    try {
      // ✅ 실제 요청이 도는지 확인용 (원하면 유지)
      // console.log("중복체크 호출:", trimmed);

      const res = await authService.checkDuplicate(trimmed);

      // ✅ axios 응답(res.data) / 커스텀 응답(res) 둘 다 대응
      const isDuplicate = Boolean(res?.data?.isDuplicate ?? res?.isDuplicate);

      // ✅ isDuplicate === true => 이미 사용 중
      if (isDuplicate) {
        setUsernameCheck({
          status: "error",
          message: "이미 사용 중인 아이디입니다",
        });
      } else {
        setUsernameCheck({
          status: "success",
          message: "사용 가능한 아이디입니다",
        });
      }
    } catch (e) {
      setUsernameCheck({
        status: "error",
        message: "중복 확인에 실패했습니다",
      });
    } finally {
      setCheckingUsername(false);
    }
  };

  const debouncedCheck = useDebounce(checkUsernameDuplicate, 300);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({ ...prev, [name]: value }));

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (serverError) setServerError("");

    // Auto-check username
    if (name === "username") {
      setUsernameCheck({ status: null, message: "" });

      const trimmed = value.trim();
      if (trimmed) {
        debouncedCheck(trimmed);
      }
    }
  };

  const validateForm = () => {
    const newErrors = {};

    const usernameError = validateUsername(formData.username);
    if (usernameError) newErrors.username = usernameError;

    const passwordError = validatePassword(formData.password);
    if (passwordError) newErrors.password = passwordError;

    if (formData.password !== formData.passwordConfirm) {
      newErrors.passwordConfirm = "비밀번호가 일치하지 않습니다";
    }

    if (!formData.name.trim()) {
      newErrors.name = "이름을 입력해주세요";
    } else if (formData.name.trim().length < 2) {
      newErrors.name = "이름은 최소 2자 이상이어야 합니다";
    }

    // 중복 체크가 성공이 아니면 막기
    if (checkingUsername) {
      newErrors.username = "아이디 중복 확인 중입니다";
    } else if (usernameCheck.status !== "success") {
      newErrors.username = "아이디 중복 확인이 필요합니다";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setLoading(true);
    setServerError("");

    try {
      await authService.signup({
        username: formData.username.trim(),
        password: formData.password,
        name: formData.name.trim(),
      });

      navigate("/login", {
        state: { message: "회원가입이 완료되었습니다. 로그인해주세요." },
      });
    } catch (error) {
      setServerError(error?.message || "회원가입에 실패했습니다");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="회원가입" subtitle="새로운 계정을 만들어보세요">
      <Box component="form" onSubmit={handleSubmit}>
        <Stack spacing={2.5}>
          <FormError message={serverError} />

          <Box>
            <FormField
              name="username"
              label="아이디"
              value={formData.username}
              onChange={handleChange}
              error={!!errors.username}
              helperText={errors.username || usernameCheck.message}
              autoFocus
              InputProps={{
                endAdornment: usernameCheck.status && (
                  <Box sx={{ display: "flex", alignItems: "center", mr: 1 }}>
                    {usernameCheck.status === "success" ? (
                      <CheckCircle
                        size={20}
                        color={theme.palette.success.main}
                      />
                    ) : (
                      <XCircle size={20} color={theme.palette.error.main} />
                    )}
                  </Box>
                ),
              }}
              sx={{
                "& .MuiFormHelperText-root": {
                  color:
                    usernameCheck.status === "success" && !errors.username
                      ? theme.palette.success.main
                      : undefined,
                },
              }}
            />
          </Box>

          <FormField
            name="password"
            label="비밀번호"
            type="password"
            value={formData.password}
            onChange={handleChange}
            error={!!errors.password}
            helperText={errors.password || "영문과 숫자 조합 8자 이상"}
          />

          <FormField
            name="passwordConfirm"
            label="비밀번호 확인"
            type="password"
            value={formData.passwordConfirm}
            onChange={handleChange}
            error={!!errors.passwordConfirm}
            helperText={errors.passwordConfirm}
          />

          <FormField
            name="name"
            label="이름"
            value={formData.name}
            onChange={handleChange}
            error={!!errors.name}
            helperText={errors.name}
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
            회원가입
          </LoadingButton>

          <Box sx={{ textAlign: "center", pt: 1 }}>
            <Link
              component={RouterLink}
              to="/login"
              sx={{
                color: theme.palette.primary.main,
                textDecoration: "none",
                fontSize: "0.9rem",
                "&:hover": { textDecoration: "underline" },
              }}
            >
              이미 계정이 있으신가요? 로그인
            </Link>
          </Box>
        </Stack>
      </Box>
    </AuthLayout>
  );
};

export default SignupPage;
