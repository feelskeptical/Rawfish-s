package com.ssafy.rawfishs;

import lombok.extern.slf4j.Slf4j;

@Slf4j
public class TestLogUtil {
    public static void startSetUp() {
        logWithDelimiter("초기화 시작");
    }

    public static void endSetUp() {
        logWithDelimiter("초기화 끝");
    }

    public static void startTest() {
        logWithDelimiter("테스트 시작");
    }

    public static void endTest() {
        logWithDelimiter("테스트 끝");
    }

    public static void startCleanup() {
        logWithDelimiter("테스트 정리 시작");
    }

    public static void endCleanup() {
        logWithDelimiter("테스트 정리 종료");
    }

    public static void logWithDelimiter(String msg) {
        System.out.println("###################################  " + msg + "  ###################################");
    }
}
