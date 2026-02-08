# 포팅 매뉴얼 (Porting Manual)

> **프로젝트:** 로피시즈 (Rawfishs) - AI 기반 스마트 회의 플랫폼
> **작성일:** 2026-02-08

---

## 목차

1. [빌드 및 배포 문서](#1-빌드-및-배포-문서)
   - [1-1. 개발 환경 및 버전 정보](#1-1-개발-환경-및-버전-정보)
   - [1-2. 서버 초기 환경 구축](#1-2-서버-초기-환경-구축)
   - [1-3. 빌드 시 사용되는 환경 변수](#1-3-빌드-시-사용되는-환경-변수)
   - [1-4. 빌드 및 배포 방법](#1-4-빌드-및-배포-방법)
   - [1-5. 배포 시 특이사항](#1-5-배포-시-특이사항)
   - [1-6. DB 접속 정보 및 프로퍼티 파일 목록](#1-6-db-접속-정보-및-프로퍼티-파일-목록)
2. [외부 서비스 정보](#2-외부-서비스-정보)
3. [DB 덤프 파일](#3-db-덤프-파일)
4. [시연 시나리오](#4-시연-시나리오)
5. [부록: 서버 아키텍처](#부록-서버-아키텍처)

---

## 1. 빌드 및 배포 문서

### 1-1. 개발 환경 및 버전 정보

#### 개발 도구 (IDE)

| 도구 | 버전 |
|:---:|:---:|
| IntelliJ IDEA | 2025.1 이상 |
| VS Code | 최신 버전 |

#### 백엔드

| 항목 | 버전 |
|:---:|:---:|
| Java (JDK) | 17 (Eclipse Temurin) |
| Spring Boot | 4.0.1 |
| Gradle | 9.2.1 |
| MySQL | 8.0 |
| Redis | 7.x |

#### 프론트엔드

| 항목 | 버전 |
|:---:|:---:|
| Node.js | v22.21.1 |
| npm | 10.9.4 |
| React | 18.3.1 |
| Vite | 7.2.4+ |

#### AI 서버

| 항목 | 버전 |
|:---:|:---:|
| Python | 3.11 |
| FastAPI | 0.128.0 |
| faster-whisper | >= 1.2.0 |
| PyTorch | >= 2.0.0 (CUDA) |
| CUDA | 12.4 |

#### 인프라

| 항목 | 버전 |
|:---:|:---:|
| Ubuntu | 24.04.3 LTS |
| Docker | 최신 |
| Docker Compose | v2 |
| Nginx | Alpine (latest) |
| Jenkins | LTS |
| OpenVidu (LiveKit) | 3.5.0 |

#### 외부 서버

| 항목 | 상세 정보 |
|:---:|:---|
| AI GPU 서버 | `ai.flipped.cloud` / RTX 3090 24GB, Ryzen 5 9600X, DDR5 64GB |
| TURN 서버 | `turn.pyan.kr` (158.180.89.153, OCI 춘천) / coturn, 3478(UDP/TCP), 5349(TLS) |

---

### 1-2. 서버 초기 환경 구축

> SSAFY EC2 서버 (Ubuntu 24.04.3 LTS) 기준

#### 1) Docker 설치

```bash
# 기존 패키지 제거
sudo apt-get remove docker docker-engine docker.io containerd runc

# 필수 패키지 설치
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg lsb-release

# Docker 공식 GPG 키 추가
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

# Docker 저장소 추가
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Docker 설치
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Docker 권한 설정 (sudo 없이 사용)
sudo usermod -aG docker $USER
```

설치 확인:
```bash
docker --version        # Docker version 29.1.5
docker compose version  # Docker Compose version v2.40.3
```

#### 2) UFW 방화벽 설정

```bash
sudo ufw enable

# 기본 포트
sudo ufw allow 22          # SSH
sudo ufw allow 80/tcp      # HTTP
sudo ufw allow 443         # HTTPS (TCP + UDP)
sudo ufw allow 443/tcp     # HTTPS TCP
sudo ufw allow 443/udp     # HTTPS UDP (TURN)

# 서비스 포트
sudo ufw allow 8080/tcp    # 백엔드 API
sudo ufw allow 9090/tcp    # Jenkins (내부)
sudo ufw allow 8989/tcp    # 기타 서비스

# OpenVidu / LiveKit 포트
sudo ufw allow 7881/tcp    # WebRTC TCP
sudo ufw allow 7885/udp    # WebRTC UDP
sudo ufw allow 1935/tcp    # RTMP (Ingress)
sudo ufw allow 50000:60000/udp  # WebRTC UDP 범위

# 모니터링
sudo ufw allow 9001/tcp    # Node Exporter 등
sudo ufw allow 9000/tcp    # MinIO

sudo ufw status
```

#### 3) Docker 네트워크 생성

```bash
# 백엔드 서비스 간 통신용 네트워크
docker network create was-net
```

> `was-net` 네트워크에 `api`, `ai`, `mysql` 컨테이너가 연결됨

#### 4) MySQL 컨테이너 생성

```bash
docker run -d \
    --name mysql \
    --network was-net \
    --restart unless-stopped \
    -e MYSQL_ROOT_PASSWORD=rawfishs \
    -e MYSQL_DATABASE=rawfishs \
    -e MYSQL_USER=rawfishs \
    -e MYSQL_PASSWORD=rawfishs \
    -v mysql_data:/var/lib/mysql \
    mysql:8.0
```

> MySQL은 외부 포트를 노출하지 않고, `was-net` 내부에서만 접근 가능

#### 5) SSL 인증서 발급 (Let's Encrypt)

```bash
# certbot 설치
sudo apt-get install -y certbot

# 인증서 발급 (standalone 방식 - 80 포트 사용)
sudo certbot certonly --standalone -d i14d207.p.ssafy.io

# 인증서 경로 확인
sudo ls /etc/letsencrypt/live/i14d207.p.ssafy.io/
# fullchain.pem, privkey.pem
```

자동 갱신 확인:
```bash
sudo certbot renew --dry-run
```

#### 6) Nginx 리버스 프록시 설정

```bash
# 설정 파일 디렉토리
mkdir -p ~/nginx
```

`~/nginx/nginx.conf` 작성 후 컨테이너 실행:

```bash
docker run -d \
    --name nginx-proxy \
    --network host \
    --restart unless-stopped \
    -v /home/ubuntu/nginx/nginx.conf:/etc/nginx/nginx.conf:ro \
    -v /etc/letsencrypt:/etc/letsencrypt:ro \
    nginx:alpine
```

> **host 네트워크 모드**: nginx가 localhost로 각 서비스(8080, 3000, 7880, 9090 등)에 접근 가능
> SSL 인증서 디렉토리를 볼륨 마운트하여 HTTPS 제공

#### 7) Jenkins 설치

```bash
# Jenkins 홈 디렉토리
mkdir -p ~/jenkins_home

docker run -d \
    --name jenkins \
    --restart unless-stopped \
    -p 127.0.0.1:9090:8080 \
    -p 50000:50000 \
    -v /home/ubuntu/jenkins_home:/var/jenkins_home \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -e JENKINS_OPTS=--prefix=/jenkins \
    jenkins/jenkins:lts
```

> - Jenkins는 `--prefix=/jenkins`로 설정하여 nginx에서 `/jenkins` 경로로 프록시
> - `docker.sock`을 마운트하여 Jenkins 내부에서 Docker 명령 실행 가능
> - 9090 포트는 `127.0.0.1`에만 바인딩 (외부 직접 접근 차단, nginx 경유)

초기 설정:
```bash
# 초기 관리자 비밀번호 확인
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

`https://i14d207.p.ssafy.io/jenkins` 접속 후:
1. 초기 비밀번호 입력
2. 권장 플러그인 설치
3. 관리자 계정 생성
4. GitLab 플러그인 설치 및 Webhook 연동 설정

#### 8) OpenVidu / LiveKit 설치

```bash
# OpenVidu 설치 스크립트 실행
cd /opt
sudo sh <(curl -fsSL http://get.openvidu.io/community/latest)
```

설치 과정에서 입력:
- Domain: sslip.io 자동 도메인 사용
- TURN: 외부 TURN 서버 (`turn.pyan.kr`) 설정

설정 파일 수정:
```bash
# /opt/openvidu/config/openvidu.env
DOMAIN_NAME=openvidu-qh4jb3eqb-43-202-63-151.sslip.io
LIVEKIT_API_KEY=APICGuezkfRJD9o
LIVEKIT_API_SECRET=laSzuDTlmrYEMc7zgTUGMB96dVPuUBQd56n083eZ8LP
```

```bash
# /opt/openvidu/config/livekit.yaml 에서 TURN 서버 설정
turn:
  enabled: true
  domain: turn.pyan.kr
  tls_port: 5349
  udp_port: 3478
  external_tls: true
```

실행:
```bash
cd /opt/openvidu
sudo docker compose up -d
```

#### 9) AI GPU 서버 세팅 (별도 서버)

> 서버: `ai.flipped.cloud` / RTX 3090 24GB, Ryzen 5 9600X, DDR5 64GB

```bash
# NVIDIA 드라이버 및 CUDA 12.4 설치
sudo apt-get install -y nvidia-driver-550
# 재부팅 후

# NVIDIA Container Toolkit 설치
distribution=$(. /etc/os-release;echo $ID$VERSION_ID)
curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | sudo gpg --dearmor -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg
curl -s -L https://nvidia.github.io/libnvidia-container/$distribution/libnvidia-container.list | \
  sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' | \
  sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list

sudo apt-get update
sudo apt-get install -y nvidia-container-toolkit
sudo nvidia-ctk runtime configure --runtime=docker
sudo systemctl restart docker

# GPU 확인
nvidia-smi
```

Docker 설치는 위 1)과 동일하게 진행 후 WhisperLiveKit 배포.

---

### 1-3. 빌드 시 사용되는 환경 변수

#### 백엔드 환경변수

> 파일 위치: `~/was/.env`

| 환경변수 | 설명 | 예시 값 |
|:---|:---|:---|
| `DATABASE_HOST` | MySQL 호스트 | `mysql` (Docker 내부 DNS) |
| `DATABASE_PORT` | MySQL 포트 | `3306` |
| `DATABASE_NAME` | 데이터베이스명 | `rawfishs` |
| `DATABASE_USER` | DB 사용자명 | `rawfishs` |
| `DATABASE_PASSWORD` | DB 비밀번호 | `rawfishs` |
| `REDIS_URL` | Redis 연결 URL | `redis://default:...@host:12991` |
| `REDIS_SSL_ENABLED` | Redis SSL 사용 여부 | `false` |
| `JWT_SECRET_KEY` | JWT 서명 비밀키 | *(보안)* |
| `JWT_ACCESS_TOKEN_EXPIRATION` | Access Token 만료시간 | `3600000` (1시간) |
| `JWT_REFRESH_TOKEN_EXPIRATION` | Refresh Token 만료시간 | `86400000` (24시간) |
| `JWT_ISSUER` | JWT 발급자 | `rawfishs` |
| `LIVEKIT_API_KEY` | LiveKit API Key | `APICGuezkfRJD9o` |
| `LIVEKIT_API_SECRET` | LiveKit API Secret | *(보안)* |
| `CORS_ALLOWED_ORIGINS` | CORS 허용 도메인 | `https://i14d207.p.ssafy.io,...` |
| `AWS_ACCESS_KEY_ID` | AWS S3 Access Key | *(보안)* |
| `AWS_SECRET_ACCESS_KEY` | AWS S3 Secret Key | *(보안)* |
| `AWS_S3_BUCKET` | S3 버킷명 | `homemate-bucket` |
| `AI_BASE_URL` | AI 서버 주소 | `http://ai:8001` |

#### 프론트엔드 환경변수

> 파일 위치: `frontend/.env` (Jenkins에서 자동 생성)

| 환경변수 | 설명 | 값 |
|:---|:---|:---|
| `VITE_API_BASE_URL` | 백엔드 API URL | `https://i14d207.p.ssafy.io/api/v1` |
| `VITE_OPENVIDU_SERVER_URL` | LiveKit WebSocket URL | `wss://i14d207.p.ssafy.io/livekit` |
| `VITE_WS_BASE_URL` | STOMP WebSocket URL | `wss://i14d207.p.ssafy.io` |
| `VITE_AI_SERVER_URL` | AI STT WebSocket URL | `wss://ai.flipped.cloud/asr` |
| `VITE_MOCK_MODE` | 목업 모드 | `false` |

#### AI 서버 환경변수

**WhisperLiveKit** (docker-compose.yml 내 설정)

| 환경변수 | 설명 |
|:---|:---|
| `REDIS_URL` | Redis 연결 URL (`.env` 파일에서 로드) |

**ai_api_server**

| 환경변수 | 설명 | 기본값 |
|:---|:---|:---|
| `GMS_KEY` | SSAFY GMS API Key | *(필수)* |
| `REDIS_HOST` | Redis 호스트 | `localhost` |
| `REDIS_PORT` | Redis 포트 | `6379` |
| `MEETING_ID` | 회의 ID | `dev-meeting` |
| `DRIFT_SENSITIVITY` | 안건이탈 감도 | `low/medium/high` |

---

### 1-4. 빌드 및 배포 방법

#### 백엔드 빌드 및 배포

**1) 소스 클론**
```bash
git clone https://lab.ssafy.com/s14-webmobile1-sub1/S14P11D207.git
cd S14P11D207/backend/rawfishs
```

**2) Gradle 빌드**
```bash
./gradlew clean build -x test
```

**3) Docker 이미지 빌드 및 Push**
```bash
docker build -t chaechaepower/rawfishs:latest .
docker push chaechaepower/rawfishs:latest
```

**4) 서버에서 배포**
```bash
# 방법 A: 단일 컨테이너 실행
sudo docker rm -f api
sudo docker run -d \
    --name api \
    --network was-net \
    -p 8080:8080 \
    --env-file /home/ubuntu/was/.env \
    -e TZ=Asia/Seoul \
    chaechaepower/rawfishs:latest

# 방법 B: docker-compose 사용
cd ~/was
export DOCKER_TAG=latest
docker compose down
docker compose up -d
```

---

#### 프론트엔드 빌드 및 배포

**Jenkins 자동 배포 (권장)**

- Jenkins URL: `https://i14d207.p.ssafy.io/jenkins`
- Job: `frontend-deploy(master)`
- Git Push 또는 수동 빌드 트리거로 실행

**Jenkins 파이프라인 단계:**

| 단계 | 내용 |
|:---:|:---|
| 1. Checkout | FE_dev 브랜치에서 소스 체크아웃 |
| 2. Create Env | `frontend/.env` 파일 자동 생성 |
| 3. Build Docker | `node:18-alpine` → `nginx:alpine` 멀티스테이지 빌드 |
| 4. Deploy | 이전 컨테이너 제거 후 새 컨테이너 실행 (3000:80) |
| 5. Cleanup | 이전 Docker 이미지 정리 (최근 2개만 유지) |

**수동 배포 시:**

```bash
# 1) 소스 클론
git clone https://lab.ssafy.com/s14-webmobile1-sub1/S14P11D207.git
cd S14P11D207

# 2) frontend/.env 파일 생성
cat > frontend/.env << 'EOF'
VITE_API_BASE_URL=https://i14d207.p.ssafy.io/api/v1
VITE_OPENVIDU_SERVER_URL=wss://i14d207.p.ssafy.io/livekit
VITE_MOCK_MODE=false
VITE_WS_BASE_URL=wss://i14d207.p.ssafy.io
VITE_AI_SERVER_URL=wss://ai.flipped.cloud/asr
EOF

# 3) Docker 이미지 빌드 (프로젝트 루트의 Dockerfile 사용)
docker build -t frontend-app:latest .

# 4) 배포
docker rm -f frontend-app
docker run -d \
    --name frontend-app \
    -p 3000:80 \
    --restart unless-stopped \
    frontend-app:latest
```

---

#### AI 서버 빌드 및 배포

**WhisperLiveKit (STT 서버)** - GPU 서버(`ai.flipped.cloud`)에서 실행

```bash
# 1) 소스 클론
git clone https://lab.ssafy.com/s14-webmobile1-sub1/S14P11D207.git
cd S14P11D207/AI/WhisperLiveKit

# 2) .env 파일 생성 (외부 Redis 사용 시)
cat > .env << 'EOF'
REDIS_URL=redis://default:<password>@<host>:<port>
EOF

# 3) Docker Compose로 실행 (GPU 필수)
# 내부 Redis 사용 시:
docker compose up -d

# 외부 Redis 사용 시:
docker compose -f docker-compose-out-redis.yml up -d
```

> **주요 실행 파라미터:**
> | 파라미터 | 값 | 설명 |
> |:---|:---|:---|
> | `--model` | `large-v3-turbo` | Whisper 모델 |
> | `--language` | `ko` | 한국어 |
> | `--min-chunk-size` | `2.0` | 최소 청크 크기 |
> | `--pcm-input` | *(플래그)* | PCM 입력 모드 |
> | `--beams` | `2` | 빔 서치 수 |

**ai_api_server (분석 서버)**

```bash
cd S14P11D207/AI/ai_api_server

docker build -t binz1215/ai-fastapi:latest .
docker run -d \
    --name ai \
    --network was-net \
    -p 8001:8001 \
    -e GMS_KEY=<SSAFY_GMS_API_Key> \
    -e REDIS_HOST=<redis_host> \
    -e REDIS_PORT=<redis_port> \
    binz1215/ai-fastapi:latest
```

---

### 1-5. 배포 시 특이사항

#### 1) Nginx 리버스 프록시

- `nginx-proxy` 컨테이너가 **host 네트워크 모드**로 실행됨
- 설정 파일: `/home/ubuntu/nginx/nginx.conf`
- SSL 인증서: Let's Encrypt (`/etc/letsencrypt/live/i14d207.p.ssafy.io/`)

| 경로 | 대상 | 설명 |
|:---|:---|:---|
| `/` | `frontend:3000` | 프론트엔드 |
| `/api` | `backend:8080` | 백엔드 REST API |
| `/ws` | `backend:8080` | STOMP WebSocket |
| `/livekit/` | `caddy:7880` | OpenVidu/LiveKit WebSocket |
| `/jenkins` | `jenkins:9090` | Jenkins CI/CD |
| `/grafana/` | `grafana:3001` | Grafana 모니터링 |

#### 2) Docker 네트워크

| 네트워크 | 용도 |
|:---|:---|
| `was-net` | 백엔드(api), AI(ai), MySQL(mysql) 컨테이너 간 통신 |
| `monitoring` | Prometheus, Grafana 모니터링 스택 |

#### 3) OpenVidu / LiveKit

- 설치 경로: `/opt/openvidu`
- 도메인: `openvidu-qh4jb3eqb-43-202-63-151.sslip.io`
- 내부 Caddy가 7880 포트에서 HTTP 제공, nginx가 `/livekit/` 경로로 프록시
- WebRTC TCP: `7881`, UDP: `50000-60000`
- TURN UDP: `443`, TURN TLS: `5349`

#### 4) TURN 서버 (coturn, 별도 개인 서버)

| 항목 | 값 |
|:---|:---|
| 소프트웨어 | coturn |
| 서버 | `turn.pyan.kr` (158.180.89.153, OCI 춘천 리전) |
| TURN 포트 | 3478 (UDP/TCP) |
| TURNS 포트 | 5349 (TLS) |
| 인증 | `webrtc` / `8X4rUUncTTrzkI5KZFYYN+3bICuB3xIz` |
| 인증서 | Let's Encrypt (자동 갱신) |

#### 5) AI STT 서버

- 별도 GPU 서버(`ai.flipped.cloud`)에서 운영
- NVIDIA RTX 3090 (24GB), CUDA 12.4 필요
- 프론트엔드에서 `wss://ai.flipped.cloud/asr`로 직접 WebSocket 연결

#### 6) MySQL

- Docker 내부 네트워크에서만 접근 가능 (포트 외부 노출 안 됨)
- 컨테이너명: `mysql`, 네트워크: `was-net`

#### 7) Redis

- 외부 Redis Labs 인스턴스 사용
- 호스트: `redis-12991.c340.ap-northeast-2-1.ec2.cloud.redislabs.com:12991`

---

### 1-6. DB 접속 정보 및 프로퍼티 파일 목록

#### DB 접속 정보

| 항목 | 값 |
|:---|:---|
| DBMS | MySQL 8.0 |
| 호스트 | `mysql` (Docker 내부 DNS) |
| 포트 | 3306 |
| 데이터베이스명 | `rawfishs` |
| 사용자명 | `rawfishs` |
| 비밀번호 | `rawfishs` |

#### Redis 접속 정보

| 항목 | 값 |
|:---|:---|
| 서비스 | Redis Labs (클라우드) |
| 호스트 | `redis-12991.c340.ap-northeast-2-1.ec2.cloud.redislabs.com` |
| 포트 | 12991 |
| SSL | 비활성화 |

#### 주요 프로퍼티/설정 파일 목록

| # | 파일 경로 | 설명 |
|:---:|:---|:---|
| 1 | `~/was/.env` | 백엔드 환경변수 (운영) |
| 2 | `backend/rawfishs/src/main/resources/application.yaml` | Spring Boot 설정 |
| 3 | `backend/rawfishs/src/main/resources/.env.example` | 백엔드 환경변수 예시 |
| 4 | `backend/rawfishs/docker-compose.yml` | 백엔드 Docker Compose |
| 5 | `backend/rawfishs/Dockerfile` | 백엔드 Dockerfile |
| 6 | `frontend/.env` | 프론트엔드 환경변수 |
| 7 | `Dockerfile` | 프론트엔드 Docker (루트) |
| 8 | `nginx.conf` | 프론트엔드 내부 nginx |
| 9 | `Jenkinsfile` | CI/CD 파이프라인 |
| 10 | `~/nginx/nginx.conf` | 리버스 프록시 nginx 설정 |
| 11 | `AI/WhisperLiveKit/docker-compose.yml` | STT 서버 Docker Compose |
| 12 | `AI/WhisperLiveKit/docker-compose-out-redis.yml` | STT 서버 (외부 Redis) |
| 13 | `AI/WhisperLiveKit/Dockerfile` | STT 서버 Dockerfile (GPU) |
| 14 | `AI/ai_api_server/Dockerfile` | AI API 서버 Dockerfile |
| 15 | `/opt/openvidu/config/openvidu.env` | OpenVidu 설정 |
| 16 | `/opt/openvidu/config/livekit.yaml` | LiveKit 설정 |

---

## 2. 외부 서비스 정보

### 2-1. OpenVidu / LiveKit (화상회의)

| 항목 | 내용 |
|:---|:---|
| 서비스 | OpenVidu Community Edition 3.5.0 (LiveKit 기반) |
| 설치 위치 | `/opt/openvidu` (SSAFY 서버에 자체 설치) |
| 도메인 | `openvidu-qh4jb3eqb-43-202-63-151.sslip.io` |
| API Key | `APICGuezkfRJD9o` |
| API Secret | `laSzuDTlmrYEMc7zgTUGMB96dVPuUBQd56n083eZ8LP` |
| 프론트엔드 접속 | `wss://i14d207.p.ssafy.io/livekit` (nginx 프록시 경유) |
| 포트 | 7880(HTTP), 7881(WebRTC TCP), 443(TURN UDP), 5349(TURN TLS) |

**활용 방법:**
1. `/opt/openvidu` 디렉토리에서 설치 스크립트 실행
2. `openvidu.env`에서 `DOMAIN_NAME`, API Key/Secret 설정
3. `docker compose up`으로 전체 스택 실행

---

### 2-2. Redis Labs (캐시/메시지 브로커)

| 항목 | 내용 |
|:---|:---|
| 서비스 | Redis Labs (클라우드 매니지드) |
| 리전 | ap-northeast-2 (서울) |
| 호스트 | `redis-12991.c340.ap-northeast-2-1.ec2.cloud.redislabs.com` |
| 포트 | 12991 |
| 용도 | STT 스트림 데이터 저장, 회의 상태 관리, Pub/Sub 메시징 |

**가입 및 활용:**
1. https://redis.io/cloud/ 접속하여 계정 생성
2. 무료 플랜으로 데이터베이스 생성 (ap-northeast-2 리전 선택)
3. 연결 URL을 백엔드 `.env`의 `REDIS_URL`에 설정

---

### 2-3. AWS S3 (파일 저장소)

| 항목 | 내용 |
|:---|:---|
| 서비스 | Amazon S3 |
| 리전 | ap-northeast-2 (서울) |
| 버킷명 | `homemate-bucket` |
| 용도 | 회의록 파일 저장 |

**가입 및 활용:**
1. AWS 콘솔(https://aws.amazon.com) 접속
2. S3 버킷 생성 (ap-northeast-2 리전)
3. IAM 사용자 생성 후 S3 접근 권한 부여
4. Access Key/Secret Key를 백엔드 `.env`에 설정

---

### 2-4. Docker Hub (컨테이너 레지스트리)

| 항목 | 내용 |
|:---|:---|
| 백엔드 이미지 | `chaechaepower/rawfishs` |
| AI 이미지 | `binz1215/ai-fastapi` |
| 용도 | Docker 이미지 빌드/배포 |

**활용:**
1. https://hub.docker.com 계정 생성
2. `docker login` 후 이미지 push/pull

---

### 2-5. TURN 서버 (WebRTC NAT 통과)

| 항목 | 내용 |
|:---|:---|
| 소프트웨어 | coturn |
| 서버 | `turn.pyan.kr` (158.180.89.153) |
| 호스팅 | Oracle Cloud Infrastructure (OCI) 춘천 리전 |
| TURN 포트 | 3478 (UDP/TCP) |
| TURNS 포트 | 5349 (TLS) |
| 인증 정보 | username=`webrtc`, credential=`8X4rUUncTTrzkI5KZFYYN+3bICuB3xIz` |
| SSL | Let's Encrypt 자동 갱신 |

**구축 방법:**
1. OCI 또는 기타 클라우드에서 인스턴스 생성
2. coturn 설치: `sudo apt install coturn`
3. `/etc/turnserver.conf`에 인증, 포트, 도메인 설정
4. Let's Encrypt 인증서 적용
5. OpenVidu의 `livekit.yaml`에 TURN 서버 정보 등록

---

### 2-6. SSAFY GMS (회의 분석)

| 항목 | 내용 |
|:---|:---|
| 서비스 | SSAFY GMS (Global Model Service) |
| URL | https://gms.ssafy.io/web |
| 내부 모델 | GPT-4o-mini (OpenAI API 호환 인터페이스) |
| 용도 | 회의록 요약, 안건 이탈 감지 |
| 사용처 | AI 서버 (`ai_api_server`) |

**활용:**
1. https://gms.ssafy.io/web 접속 후 SSAFY 계정으로 로그인
2. API Key 발급
3. AI 서버의 `GMS_KEY` 환경변수에 설정

---

### 2-7. GitLab (소스코드 관리)

| 항목 | 내용 |
|:---|:---|
| URL | `https://lab.ssafy.com/s14-webmobile1-sub1/S14P11D207.git` |
| CI/CD | Jenkins 연동 (GitLab Webhook → Jenkins 자동 빌드) |

---

### 2-8. Let's Encrypt (SSL 인증서)

| 대상 | 도메인 |
|:---|:---|
| SSAFY 서버 | `i14d207.p.ssafy.io` |
| TURN 서버 | `turn.pyan.kr` |

- 자동 갱신 설정 적용

---

## 3. DB 덤프 파일

> 파일: `exec/rawfishs_dump.sql` (스키마 전용, 데이터 미포함)

| 테이블 | 설명 |
|:---|:---|
| `user` | 사용자 정보 |
| `meeting` | 회의 정보 |
| `meeting_participant` | 회의 참여자 (user, meeting FK) |
| `agenda` | 안건 (meeting FK) |

- DBMS: MySQL 8.0
- 문자셋: `utf8mb4`
- Spring Boot JPA(Hibernate) DDL Auto 사용 시 자동 생성됨

---

## 4. 시연 시나리오

### 4-1. 회원가입 및 로그인

#### 시나리오 1: 회원가입

| 단계 | 동작 |
|:---:|:---|
| 1 | 브라우저에서 `https://i14d207.p.ssafy.io` 접속 |
| 2 | 랜딩 페이지 확인 (Hero Section, Features Section, CTA Section) |
| 3 | 우측 상단 **"로그인"** 버튼 클릭 |
| 4 | 로그인 페이지에서 **"회원가입"** 링크 클릭 |
| 5 | 이름, 이메일, 비밀번호 입력 후 **"가입하기"** 버튼 클릭 |
| 6 | 가입 완료 후 로그인 페이지로 자동 이동 |

#### 시나리오 2: 로그인

| 단계 | 동작 |
|:---:|:---|
| 1 | 이메일, 비밀번호 입력 |
| 2 | **"로그인"** 버튼 클릭 |
| 3 | 메인 페이지(대시보드)로 이동 |

---

### 4-2. 회의 생성

#### 시나리오 3: 새 회의 생성

| 단계 | 동작 |
|:---:|:---|
| 1 | 메인 페이지에서 **"회의 만들기"** 버튼 클릭 |
| 2 | **Step 1** - 회의 기본 정보 입력 (제목, 설명) |
| 3 | **Step 2** - 안건(Agenda) 설정: **"안건 추가"** 클릭 → 안건 제목 입력 (복수 안건 추가 가능, 드래그로 순서 변경) |
| 4 | **Step 3** - 미디어 설정: 카메라/마이크 선택 및 미리보기 테스트 |
| 5 | **"회의 생성"** 버튼 클릭 |
| 6 | 초대 코드 모달 표시 → 코드 복사 가능 |

---

### 4-3. 회의 참여

#### 시나리오 4: 초대 코드로 참여

| 단계 | 동작 |
|:---:|:---|
| 1 | 메인 페이지에서 **"회의 참여"** 버튼 클릭 |
| 2 | 초대 코드 입력 |
| 3 | 참여자 이름 입력 (게스트인 경우) |
| 4 | 미디어 설정 페이지에서 카메라/마이크 확인 |
| 5 | **"회의 참여"** 버튼 클릭 → 회의실 입장 |

---

### 4-4. 회의 진행

#### 시나리오 5: 화상 회의 진행

**회의실 화면 구성:**

| 위치 | 구성 요소 |
|:---|:---|
| 상단 | 회의 제목, 타이머 |
| 중앙 | 참여자 비디오 패널 (VideoPanel) |
| 좌측 | 안건 패널 (AgendaPanel) |
| 우측 | 사이드 패널 (채팅/STT) |
| 하단 | 컨트롤 바 |

**주요 기능:**

| 기능 | 동작 |
|:---|:---|
| 비디오/오디오 제어 | 하단 컨트롤바에서 카메라 ON/OFF, 마이크 ON/OFF, 화면 공유, 장치 설정 변경 |
| 안건 관리 | 좌측 패널에서 안건 확인, 완료 체크(체크박스), 안건 추가/수정/삭제, 안건별 타이머 |
| 발언권 관리 | 발언권 요청(큐에 추가), 발언권 부여/해제 |
| 타이머 | 안건별 타이머 시작/정지/리셋, 플로팅 타이머 표시 |

---

### 4-5. 실시간 AI STT (음성 인식)

#### 시나리오 6: 실시간 전사

| 단계 | 동작 |
|:---:|:---|
| 1 | 회의 진행 중 마이크가 켜져 있으면 자동으로 STT 작동 |
| 2 | 우측 사이드 패널의 **"STT"** 탭 클릭 |
| 3 | 실시간으로 발언 내용이 텍스트로 표시 (화자 구분, 타임스탬프 포함) |
| 4 | AI가 안건 이탈을 감지하면 알림 표시 |

---

### 4-6. 회의 종료

#### 시나리오 7: 회의 종료

| 단계 | 동작 |
|:---:|:---|
| 1 | 회의 호스트가 **"회의 종료"** 버튼 클릭 |
| 2 | 종료 확인 다이얼로그 표시 |
| 3 | **"종료"** 클릭 시 모든 참여자에게 종료 알림 |
| 4 | 회의 종료 페이지로 이동 |
| 5 | 회의 요약 생성 중 로딩 표시 |

---

### 4-7. 회의록 확인

#### 시나리오 8: 회의 결과 확인

| 단계 | 동작 |
|:---:|:---|
| 1 | 회의 종료 후 **"회의록 보기"** 버튼 클릭 |
| 2 | 회의 요약 페이지로 이동 |
| 3 | 회의 기본 정보 (제목, 일시, 참여자) 확인 |
| 4 | AI 기반 회의 요약 확인 |
| 5 | 안건별 논의 내용 확인 |
| 6 | 전체 STT 기록 확인 |

---

### 4-8. 마이페이지 / 회의 이력

#### 시나리오 9: 과거 회의 조회

| 단계 | 동작 |
|:---:|:---|
| 1 | 상단 메뉴에서 **"마이페이지"** 클릭 |
| 2 | 참여했던 회의 목록 확인 |
| 3 | 특정 회의 클릭 시 해당 회의 요약 페이지로 이동 |

---

## 부록: 서버 아키텍처

![시스템 아키텍처](./images/RawFish's%20System%20Architecture.png)
