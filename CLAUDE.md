# Claude Code 작업 가이드

## Git 커밋 컨벤션

### 커밋 메시지 형식
```
[카테고리] 타입 : 커밋 메시지
```

### 카테고리
- `[FE]` : 프론트엔드
- `[BE]` : 백엔드
- `[AI]` : AI 서버
- `[INFRA]` : 인프라, DevOps, 배포 설정

### 타입
- `feat` : 새로운 기능 추가
- `fix` : 버그 수정
- `refactor` : 코드 리팩토링
- `style` : 코드 포맷팅, 세미콜론 누락 등 (코드 변경 없음)
- `docs` : 문서 수정
- `test` : 테스트 코드 추가/수정
- `chore` : 빌드 업무, 패키지 매니저 설정 등

### 예시
```
[FE] feat : 로그인 페이지 UI 구현
[BE] fix : 회원가입 API 유효성 검증 오류 수정
[INFRA] feat : Jenkins CI/CD 파이프라인 구축
[AI] feat : STT 모델 연동
```

### 주의사항
- **절대 Co-Authored-By, Claude, AI 등의 서명을 넣지 말 것**
- 커밋 메시지는 한글로 작성
- 명령형으로 작성 (예: "추가함" ❌, "추가" ⭕)

## 프로젝트 환경 설정

### 서버 정보
- Domain: `i14d207.p.ssafy.io`
- Ports: 22 (SSH), 80 (HTTP), 443 (HTTPS)
- SSL: Let's Encrypt 인증서 적용됨

### 배포 구조
```
nginx (80, 443)
├─ /api/v1 → backend:8080 (REST API)
├─ /ws → backend:8080 (WebSocket)
├─ /livekit → caddy:7880 (LiveKit WebSocket)
├─ /jenkins → jenkins:9090
└─ / → frontend:3000

OpenVidu/LiveKit
├─ 7880 (WebSocket - Caddy 내부 HTTP)
└─ 7881 (WebRTC TCP)
```

### 환경변수

#### 프론트엔드 (.env)
```bash
VITE_API_BASE_URL=https://i14d207.p.ssafy.io/api/v1
VITE_OPENVIDU_SERVER_URL=ws://i14d207.p.ssafy.io:7880
VITE_WS_BASE_URL=wss://i14d207.p.ssafy.io/ws
VITE_AI_SERVER_URL=ws://[AI_SERVER_URL]:8000/asr
```

#### 백엔드 (~/was/.env)
```bash
# Database
DATABASE_HOST=mysql
DATABASE_PORT=3306
DATABASE_NAME=rawfishs
DATABASE_USER=rawfishs
DATABASE_PASSWORD=rawfishs

# Redis
REDIS_URL=redis://default:[password]@[host]:12991
REDIS_SSL_ENABLED=false

# JWT
JWT_SECRET_KEY=[secret]
JWT_ACCESS_TOKEN_EXPIRATION=3600000
JWT_REFRESH_TOKEN_EXPIRATION=86400000
JWT_ISSUER=rawfishs

# LiveKit (OpenVidu 3.x)
LIVEKIT_API_KEY=APICGuezkfRJD9o
LIVEKIT_API_SECRET=laSzuDTlmrYEMB96dVPuUBQd56n083eZ8LP

# CORS
CORS_ALLOWED_ORIGINS=http://i14d207.p.ssafy.io/,http://localhost:3000

# AWS S3
AWS_ACCESS_KEY_ID=[key]
AWS_SECRET_ACCESS_KEY=[secret]
AWS_S3_BUCKET=homemate-bucket
```

### OpenVidu 설정
- 설치 경로: `/opt/openvidu`
- 설정 파일: `/opt/openvidu/config/openvidu.env`
- Domain: `openvidu-qh4jb3eqb-43-202-63-151.sslip.io`

## 배포 방법

### 백엔드 재배포
```bash
sudo docker rm -f api
sudo docker run -d --name api --network was-net -p 8080:8080 --env-file /home/ubuntu/was/.env chaechaepower/rawfishs:latest
```

### 프론트엔드 재배포
- Jenkins를 통한 자동 배포
- Job: `frontend-deploy(master)` (FE_dev 브랜치로 변경 필요)
- 수동 빌드 트리거 또는 Git push 시 자동 실행

### nginx 재시작
```bash
sudo docker restart nginx-proxy
```

## 작업 이력

### 2026-01-29
- nginx에 LiveKit(/livekit), WebSocket(/ws) 프록시 설정 추가
- 프론트엔드 .env 서버 환경으로 업데이트
- 백엔드에 LiveKit API 키 환경변수 추가
- Jenkinsfile FE_dev 브랜치 및 서버 환경 설정으로 수정
- OpenVidu/LiveKit WebSocket 연결 문제 해결:
  * Caddy path 매칭 수정 (/rtc → /rtc*)
  * 프론트엔드 VITE_OPENVIDU_SERVER_URL 수정 (ws://openvidu-qh4jb3eqb-43-202-63-151.sslip.io:7880)
  * LiveKit는 7780 포트에서 실행, Caddy가 7880에서 7780으로 프록시
