# Python 3.11 베이스 이미지
FROM python:3.11-slim

# 작업 디렉토리 설정
WORKDIR /app

# 시스템 패키지 설치 (안정화 버전)
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        gcc \
        g++ \
        git \
        ffmpeg \
        libsndfile1 \
    ; \
    rm -rf /var/lib/apt/lists/*

# requirements.txt 복사 및 의존성 설치
COPY requirements.txt .
RUN python -m pip install --upgrade pip setuptools wheel && \
    pip install --no-cache-dir -r requirements.txt

# 애플리케이션 코드 복사
COPY . .

# 포트 노출
EXPOSE 8001

# 환경 변수
ENV PYTHONUNBUFFERED=1

# uvicorn으로 FastAPI 서버 실행
CMD ["uvicorn", "main_copy:app", "--host", "0.0.0.0", "--port", "8001"]
