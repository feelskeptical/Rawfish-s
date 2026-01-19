package com.ssafy.rawfishs.common.exception;

import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public class BusinessException extends RuntimeException {
    private final BaseErrorType errorType;
}