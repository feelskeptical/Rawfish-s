package com.ssafy.rawfishs.common.exception;

import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import com.ssafy.rawfishs.common.response.error.ErrorResponse;
import com.ssafy.rawfishs.common.response.error.ErrorType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class GlobalExceptionHandler {

    /* BusinessException 예외 처리 */
    @ExceptionHandler(BusinessException.class)
    protected ResponseEntity<?> handleBusinessException(final BusinessException e) {
        BaseErrorType error = e.getErrorType();
        log.error("[error] {}", error.getMessage());

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error));
    }

    /* Validation 실패 예외 처리 */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    protected ResponseEntity<?> handleValidationException(final MethodArgumentNotValidException e) {
        Map<String, String> errors = e.getBindingResult()
                .getFieldErrors()
                .stream()
                .collect(Collectors.toMap(FieldError::getField, FieldError::getDefaultMessage));

        BaseErrorType error = ErrorType.ARGUMENT_VALID_FAILED;
        log.error("[error] {}", error.getMessage());

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error, errors));
    }

    /* 존재하지 않는 URL 호출 예외 처리 */
    @ExceptionHandler(NoResourceFoundException.class)
    protected ResponseEntity<?> handleNoResourceFoundException(final NoResourceFoundException e) {
        log.error("[error] {}", e.getMessage());
        BaseErrorType error = ErrorType.NOT_FOUND_URL;

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error));
    }


    /* 기타 예외 처리 */
    @ExceptionHandler(Exception.class)
    protected ResponseEntity<?> handleGeneralException(final Exception e) {
        log.error("[error] {}", e.getMessage());
        BaseErrorType error = ErrorType.INTERNAL_SERVER_ERROR;

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error));
    }
}

