package com.ssafy.rawfishs.common.response.error;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.*;

@Getter
@RequiredArgsConstructor
public enum ErrorType implements BaseErrorType {

    // GLOBAL
    INTERNAL_SERVER_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "GLOBAL_001", "서버 내부 에러입니다. 관리자에게 문의하세요."),
    ARGUMENT_VALID_FAILED(UNPROCESSABLE_ENTITY, "GLOBAL_002", "유효하지 않은 요청 데이터입니다."),
    NOT_FOUND_URL(NOT_FOUND, "GLOBAL_003", "존재하지 않는 URL입니다."),

    // USER
    ALREADY_EXIST_USERNAME(CONFLICT,"USER_001", "이미 존재하는 사용자 아이디입니다."),
    USER_NOT_FOUND(NOT_FOUND,"USER_002","존재하지 않는 사용자입니다." ),

    // AUTH
    INVALID_CREDENTIALS(UNAUTHORIZED, "AUTH_001", "해당 사용자의 정보가 없거나 일치하지 않아 처리할 수 없습니다"),
    FAILED_AUTHENTICATION(UNAUTHORIZED, "AUTH_002", "인증에 실패하였습니다"),
    INVALID_ACCESS_TOKEN(UNAUTHORIZED, "AUTH_003", "잘못된 액세스 토큰입니다."),
    COOKIE_NOT_FOND(NOT_FOUND,"AUTH_004","쿠키를 찾을 수 없습니다."),
    EXPIRED_ACCESS_TOKEN(UNAUTHORIZED, "AUTH_005", "만료된 토큰입니다"),
    MALFORMED_ACCESS_TOKEN(UNAUTHORIZED, "AUTH_006", "잘못된 형식의 토큰입니다"),
    UNKNOWN_TOKEN_ERROR(UNAUTHORIZED,"AUTH_007","알 수 없는 JWT 토큰 에러입니다."),

    // MEETING
    MEETING_NOT_FOUND(NOT_FOUND, "MEETING_001", "해당 회의가 존재하지 않습니다."),
    MEETING_NOT_ACTIVE(CONFLICT, "MEETING_002", "현재 회의가 진행 중이 아닙니다."),
    INVALID_MEETING_EVENT_TYPE(NOT_FOUND, "MEETING_003", "유효하지 않은 회의 이벤트 타입입니다."),

    // MEETING QUEUE
    ALREADY_JOINED_QUEUE(CONFLICT, "MEETING_QUEUE_001", "이미 발언 대기열에 등록된 사용자입니다."),
    MEETING_QUEUE_USER_NOT_FOUND(NOT_FOUND, "MEETING_QUEUE_002","발언 대기열에 등록되지 않은 사용자입니다."),

    // MEETING_PARTICIPANT
    MEETING_ACCESS_DENIED(UNAUTHORIZED, "MEETING_PARTICIPANT_001", "해당 회의 접근 권한이 없습니다."),
    MEETING_HOST_REQUIRED(FORBIDDEN, "MEETING_PARTICIPANT_002", "회의 호스트 권한이 필요합니다."),
    MEETING_PARTICIPANT_NOT_FOUND(NOT_FOUND,"MEETING_PARTICIPANT_003","존재하지 않는 회의 참여자입니다." ),
    CURRENT_MEETING_NOT_FOUND(NOT_FOUND, "MEETING_PARTICIPANT_004","현재 참가중인 회의가 없습니다."),

    // MEETING_REPORT
    AI_MEETING_REPORT_GENERATION_FAILED(BAD_GATEWAY, "AI_MEETING_REPORT_001", "AI 회의 리포트 생성에 실패했습니다."),

    // S3
    FILE_UPLOAD_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "FILE_001", "파일 업로드에 실패했습니다."),
    FILE_DOWNLOAD_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "FILE_002", "파일 다운로드에 실패했습니다."),
    ;

    private final HttpStatus status;
    private final String code;
    private final String message;

    @Override
    public HttpStatus getStatus() {
        return status;
    }

    @Override
    public String getCode() {
        return code;
    }

    @Override
    public String getMessage() {
        return message;
    }
}
