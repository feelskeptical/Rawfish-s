FROM nvidia/cuda:12.4.1-cudnn-devel-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive
ENV PYTHONUNBUFFERED=1
# [핵심 1] 파이썬이 현재 폴더(/app)를 모듈 경로로 최우선 인식하게 설정
ENV PYTHONPATH=/app:$PYTHONPATH

WORKDIR /app

ARG EXTRAS
ARG HF_PRECACHE_DIR
ARG HF_TKN_FILE

# 1. 시스템 의존성 설치
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        python3 \
        python3-pip \
        python3-venv \
        ffmpeg \
        git \
        build-essential \
        python3-dev \
        libsndfile1 \
        ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# 2. 가상환경 설정
RUN python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# 3. PyTorch 설치 (시간이 오래 걸리므로 캐싱 활용을 위해 코드 복사 전에 수행)
RUN pip3 install --upgrade pip setuptools wheel && \
    pip3 --disable-pip-version-check install --timeout=120 --retries=5 \
        --index-url https://download.pytorch.org/whl/cu124 \
        torch torchaudio \
    || \
    (echo "Retrying PyTorch install..." && \
        pip3 --disable-pip-version-check install --timeout=300 --retries=3 \
            --index-url https://download.pytorch.org/whl/cu124 \
            torch torchvision torchaudio)

# 추가 라이브러리 설치 (시간이 오래 걸리므로 캐싱 활용을 위해 코드 복사 전에 수행)
RUN pip3 install redis
# 4. 소스코드 복사
COPY . .

# 5. [핵심 2] 패키지 설치 (Editable Mode)
# -e 옵션을 쓰면 '설치'가 아니라 '연결'이 됩니다. 
# 이후 볼륨 마운트로 /app이 덮어씌워져도, 라이브러리는 마운트된 코드를 바라봅니다.
RUN if [ -n "$EXTRAS" ]; \
    then \
      pip install -e ".[$EXTRAS]"; \
    else \
      pip install -e .; \
    fi

# 6. 허깅페이스 캐시 설정 (기존 유지)
VOLUME ["/root/.cache/huggingface/hub"]

RUN if [ -n "$HF_PRECACHE_DIR" ]; \
    then \
      mkdir -p /root/.cache/huggingface/hub && \
      cp -r $HF_PRECACHE_DIR/* /root/.cache/huggingface/hub; \
    fi

RUN if [ -n "$HF_TKN_FILE" ]; \
    then \
      mkdir -p /root/.cache/huggingface && \
      cp $HF_TKN_FILE /root/.cache/huggingface/token; \
    fi

EXPOSE 8000

# [핵심 3] ENTRYPOINT 제거 및 기본 CMD 설정
# 이제 docker-compose의 'command'가 이 설정을 덮어쓸 수 있습니다.
# 아무 옵션 없이 실행될 때를 대비한 기본값입니다.
CMD ["python", "-m", "whisperlivekit.basic_server", "--model", "large-v3-turbo", "--language", "ko", "--min-chunk-size", "2.0", "--audio-min-len", "0.5", "--frame-threshold", "150", "--beams", "3", "--host", "0.0.0.0", "--port", "8000"]