@echo off
chcp 65001 > nul
title Frontend Dev Server

echo ========================================
echo   Frontend Development Server
echo ========================================
echo.

cd /d "%~dp0frontend"

:: node_modules 폴더 확인
if not exist "node_modules" (
    echo [!] node_modules 폴더가 없습니다. 의존성을 설치합니다...
    echo.
    call yarn install
    if errorlevel 1 (
        echo [X] 의존성 설치 실패!
        pause
        exit /b 1
    )
    echo.
    echo [O] 의존성 설치 완료!
    echo.
)

echo [*] 개발 서버를 시작합니다...
echo [*] 브라우저에서 http://localhost:5173 으로 접속하세요
echo.
call yarn dev

pause
