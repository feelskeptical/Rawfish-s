package com.ssafy.rawfishs.presentation.websocket.exception;

import com.ssafy.rawfishs.common.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public class WebSocketException extends RuntimeException {
    private final BaseErrorType errorType;
}
