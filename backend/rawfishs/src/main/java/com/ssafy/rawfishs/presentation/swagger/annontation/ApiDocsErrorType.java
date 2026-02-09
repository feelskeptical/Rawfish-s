package com.ssafy.rawfishs.presentation.swagger.annontation;

import com.ssafy.rawfishs.common.response.error.ErrorType;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface ApiDocsErrorType {
    ErrorType[] value();
}