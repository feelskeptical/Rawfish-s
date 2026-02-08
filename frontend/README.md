# 로피시즈 :: 스마트 회의 플랫폼 - Frontend

LiveKit 기반 실시간 화상회의와 음성 인식(STT)을 활용한 스마트 회의 플랫폼의 프론트엔드입니다.

## 기술 스택

| 분류 | 기술 | 버전 |
|------|------|------|
| Runtime | Node.js | v22.21.1 |
| Package Manager | npm | v10.9.4 |
| Build Tool | Vite | 7.3.1 |
| Framework | React | 18.3.1 |
| Routing | React Router | 7.12.0 |
| 상태 관리 | Recoil | 0.7.7 |
| UI | MUI (Material-UI) | 7.3.0 |
| 폼 관리 | React Hook Form + Yup | 7.71.1 / 1.7.1 |
| HTTP 통신 | Axios | 1.12.0 |
| WebSocket | @stomp/stompjs + SockJS | 7.2.1 / 1.6.1 |
| 화상회의 | livekit-client | 2.17.0 |
| 비디오 효과 | @livekit/track-processors | 0.7.0 |
| 가상화 | react-window | 2.2.6 |
| 애니메이션 | Framer Motion | - |
| 아이콘 | lucide-react | - |

## 개발 환경 설정

### 사전 요구사항

- Node.js v22 이상
- npm v10 이상

### 설치 및 실행

```bash
# 프로젝트 클론
git clone https://lab.ssafy.com/s14-webmobile1-sub1/S14P11D207.git
cd S14P11D207/frontend

# 의존성 설치
npm install

# 환경변수 설정
cp .env.example .env
# .env 파일을 실제 환경에 맞게 수정

# 개발 서버 실행
npm run dev
```

### 환경변수 (.env)

```bash
# 백엔드 API 서버
VITE_API_BASE_URL=https://i14d207.p.ssafy.io/api/v1

# LiveKit WebSocket (화상회의)
VITE_OPENVIDU_SERVER_URL=wss://i14d207.p.ssafy.io/livekit

# STOMP WebSocket (회의 상태 동기화)
VITE_WS_BASE_URL=wss://i14d207.p.ssafy.io

# AI STT 서버
VITE_AI_SERVER_URL=wss://ai.flipped.cloud/asr

# 목업 모드 (백엔드 없이 테스트)
VITE_MOCK_MODE=false
```

### 스크립트

```bash
npm run dev       # 개발 서버 (HMR)
npm run build     # 프로덕션 빌드 (dist/)
npm run preview   # 빌드 결과 미리보기
npm run lint      # ESLint 코드 검사
```

## 프로젝트 구조

```
frontend/
├── public/                          # 정적 리소스
│   ├── backgrounds/                 # 배경 이미지
│   ├── logo.png                     # 로고
│   └── landing.png                  # 랜딩 이미지
├── src/
│   ├── main.jsx                     # 진입점
│   ├── App.jsx                      # 루트 (RecoilRoot, ThemeProvider, BrowserRouter)
│   ├── routes/
│   │   └── Router.jsx               # 라우트 정의
│   ├── pages/                       # 페이지 컴포넌트
│   │   ├── LandingPage.jsx
│   │   ├── auth/
│   │   │   ├── LoginPage.jsx
│   │   │   └── SignupPage.jsx
│   │   ├── MyPage.jsx
│   │   ├── CreateMeetingFlowPage.jsx
│   │   ├── JoinMeetingFlowPage.jsx
│   │   ├── MediaSetupPage.jsx
│   │   ├── MeetingRoomPage.jsx
│   │   ├── MeetingEndPage.jsx
│   │   └── MeetingSummaryPage.jsx
│   ├── components/                  # UI 컴포넌트 (44개)
│   │   ├── auth/                    # 인증 (ProtectedRoute, FormField 등)
│   │   ├── common/                  # 공통 (AppHeader, StepIndicator 등)
│   │   ├── create/                  # 회의 생성 (안건 관리, 템플릿, 단계별 폼)
│   │   ├── join/                    # 회의 참여 (코드 입력, 확인)
│   │   ├── home/                    # 홈 (환영 섹션, 최근 회의)
│   │   ├── landing/                 # 랜딩 (Hero, Features, CTA, Footer)
│   │   ├── meeting/                 # 회의실
│   │   │   ├── VideoPanel.jsx           # 비디오 그리드
│   │   │   ├── ParticipantVideoCard.jsx # 참가자 비디오 카드
│   │   │   ├── SidePanel.jsx            # 스크립트/대기열/참가자/채팅
│   │   │   ├── AgendaPanel.jsx          # 안건 패널
│   │   │   ├── InteractionArea.jsx      # 하단 컨트롤 바
│   │   │   ├── ViewingArea.jsx          # 상단 정보 영역
│   │   │   ├── FloatingTimer.jsx        # 플로팅 타이머
│   │   │   ├── TimerDialog.jsx          # 타이머 설정
│   │   │   ├── DeviceSettingsDialog.jsx # 장치 설정
│   │   │   ├── MeetingInfoDialog.jsx    # 회의 정보
│   │   │   └── layouts/
│   │   │       ├── DesktopMeetingLayout.jsx
│   │   │       └── MobileMeetingLayout.jsx
│   │   └── dev/
│   │       └── VadDevPanel.jsx      # VAD 디버그 패널
│   ├── hooks/                       # 커스텀 훅
│   │   ├── useAuth.js               # 인증 상태
│   │   ├── useLiveKit.js            # LiveKit 세션/트랙
│   │   ├── useOpenVidu.js           # 회의 전체 오케스트레이션
│   │   ├── useMeetingSocket.js      # STOMP WebSocket
│   │   ├── useAiTranscription.js    # AI 음성 인식
│   │   └── useMediaSetup.js         # 미디어 장치 설정
│   ├── services/                    # 서비스 레이어
│   │   ├── authService.js           # 인증 API
│   │   ├── meetingService.js        # 회의 REST API
│   │   ├── livekitService.js        # LiveKit 세션/트랙
│   │   ├── meetingWsClient.js       # STOMP WebSocket 클라이언트
│   │   ├── meetingWsService.js      # WebSocket 메시지 핸들링
│   │   ├── aiTranscriptionClient.js # AI STT WebSocket
│   │   ├── audioProcessor.js        # WebM/Opus 오디오 처리
│   │   ├── pcmAudioProcessor.js     # PCM 오디오 + VAD
│   │   ├── turnService.js           # TURN 서버 설정
│   │   └── openViduService.js       # OpenVidu (레거시)
│   ├── store/                       # Recoil 상태
│   │   ├── authState.js             # 인증 (isAuthenticated, user)
│   │   └── openViduState.js         # 미디어/세션 상태 (13개 atom)
│   ├── theme/                       # MUI 테마
│   │   ├── theme.js                 # 테마 설정 (Pretendard, 컴포넌트 오버라이드)
│   │   └── palette.js               # 색상 팔레트 (Primary: #39C5BB, 다크 모드)
│   └── utils/                       # 유틸리티
│       ├── apiClient.js             # Axios 인스턴스 (토큰 자동 재발급)
│       ├── constants.js             # 상수
│       ├── authUtils.js             # 토큰 관리
│       ├── authSync.js              # 멀티 탭 인증 동기화
│       ├── mediaRegistry.js         # 미디어 스트림 관리
│       └── reconnectManager.js      # 재연결 관리
├── .env.example
├── vite.config.js
├── eslint.config.js
├── package.json
└── index.html
```

## 라우트

| 경로 | 페이지 | 설명 |
|------|--------|------|
| `/` | LandingPage | 서비스 소개 |
| `/login` | LoginPage | 로그인 |
| `/signup` | SignupPage | 회원가입 |
| `/mypage` | MyPage | 마이페이지 |
| `/create` | CreateMeetingFlowPage | 회의 생성 (3단계) |
| `/join` | JoinMeetingFlowPage | 초대 코드로 참여 |
| `/join/:code` | JoinMeetingFlowPage | URL로 참여 |
| `/media-setup` | MediaSetupPage | 장치 사전 설정 |
| `/meeting/:roomId` | MeetingRoomPage | 화상회의실 |
| `/meeting/:roomId/end` | MeetingEndPage | 회의 종료 |
| `/summary/:roomId` | MeetingSummaryPage | 회의 요약 리포트 |

## 아키텍처

### 레이어 구조

```
Pages (화면 단위)
  └── Components (재사용 UI)
        └── Hooks (비즈니스 로직)
              └── Services (API/WebSocket/미디어)
                    └── Store (Recoil 전역 상태)
                          └── Utils (공용 함수)
```

### 통신 구조

```
프론트엔드
  ├── REST API (Axios) ──────→ 백엔드 :8080/api/v1
  │     └── 회의 CRUD, 인증, 사용자 관리
  ├── STOMP WebSocket ───────→ 백엔드 :8080/ws
  │     └── 안건 상태, 타이머, 발언 대기열, 참가자 동기화
  ├── LiveKit WebSocket ─────→ LiveKit :7880
  │     └── 비디오/오디오 스트림, 화면 공유, 채팅 (Data Channel)
  └── AI WebSocket ──────────→ AI 서버 /asr
        └── PCM 오디오 전송 → STT 결과 수신
```

### 반응형 레이아웃

- **데스크톱**: 좌측 안건 패널 | 중앙 비디오 | 우측 사이드패널
- **모바일**: 전체 화면 비디오 + 하단 퀵 액세스 바 + 바텀 시트 (One UI 스타일)

## 주요 기능

### 화상회의
- LiveKit 기반 실시간 비디오/오디오 통신
- 화면 공유 (시스템 오디오 포함)
- 카메라/마이크 실시간 ON/OFF
- 비디오 효과 (배경 블러, 가상 배경)
- 자체 coturn TURN 서버로 NAT/방화벽 환경 대응

### 회의 관리
- 안건 기반 회의 생성 (템플릿 지원)
- 초대 코드/URL을 통한 회의 참여
- 실시간 안건 체크리스트 동기화
- 안건별 타이머 (호스트 제어)
- 발언 요청 대기열
- 참가자 목록 실시간 갱신

### 음성 인식 (STT)
- PCM 오디오 스트림을 AI 서버에 실시간 전송
- VAD(Voice Activity Detection) 필터링으로 음성 구간만 전송
- 자동 캘리브레이션 (환경 소음 적응)
- 실시간 스크립트 표시 (react-window 가상화 적용)

### 채팅
- LiveKit Data Channel 기반 P2P 채팅
- 읽지 않은 메시지 수 표시
- 세션 종료 시 자동 소멸

### 인증
- JWT 기반 인증 (Access Token + Refresh Token)
- 토큰 만료 시 자동 재발급 (Axios 인터셉터)
- BroadcastChannel API로 멀티 탭 인증 동기화
- 게스트 모드 지원 (비회원 회의 참여)

## 배포

### Docker 빌드

프로젝트 루트의 `Dockerfile`로 멀티 스테이지 빌드:

```
1단계: node:18-alpine에서 npm install → npm run build
2단계: nginx:alpine에서 dist/ 정적 파일 서빙 (포트 80)
```

### Jenkins CI/CD

`Jenkinsfile`을 통한 자동 배포 파이프라인:

1. **Checkout** - GitLab `FE_dev` 브랜치 클론
2. **Create Env** - 서버 환경 `.env` 파일 생성
3. **Build** - Docker 이미지 빌드 및 태깅
4. **Deploy** - 컨테이너 교체 (포트 3000:80)
5. **Cleanup** - 최신 2개 버전 외 이미지 정리

### 배포 환경

```
nginx (80, 443)
├─ /           → frontend:3000
├─ /api/v1     → backend:8080
├─ /ws         → backend:8080 (STOMP WebSocket)
└─ /livekit    → caddy:7880 (LiveKit WebSocket)
```

## 디자인 시스템

- **테마**: 다크 모드 (`#0B0F19` 배경)
- **Primary Color**: `#39C5BB` (청록색)
- **폰트**: Pretendard
- **컴포넌트**: MUI v7 커스텀 오버라이드
- **아이콘**: lucide-react
- **반응형**: MUI breakpoints (xs ~ xxl)
