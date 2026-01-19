package com.ssafy.rawfishs.common.response.error;

import org.springframework.http.HttpStatus;

public interface BaseErrorType {

    HttpStatus getStatus();

    String getCode();

    String getMessage();
}
