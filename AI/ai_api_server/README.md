# AI API Server

FastAPI 기반 AI 회의 분석 서버. 백그라운드 워커들이 자동으로 실행됩니다.

## 기능

- **Rollup 5분 워커**: 5분 단위로 회의 내용을 요약
- **Drift Check 워커**: 안건 이탈 감지 및 알림

## 설치

```bash
pip install -r requirements.txt
```

## 환경 변수 설정

`.env.example` 파일을 `.env`로 복사하고 필요한 값을 설정하세요:

```bash
cp .env.example .env
```

필수 환경 변수:
- `GMS_KEY`: OpenAI API 키
- `REDIS_HOST`: Redis 서버 주소 (기본값: localhost)
- `REDIS_PORT`: Redis 포트 (기본값: 6379)
- `MEETING_ID`: 회의 ID (기본값: dev-meeting)
- `DRIFT_SENSITIVITY`: 안건 이탈 민감도 (low/medium/high)

## 실행

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8001
```

## API 엔드포인트

- `GET /`: 서버 상태 확인
- `GET /hello?name={name}`: 인사 메시지
- `GET /health`: 헬스 체크
- `GET /workers/status`: 워커 상태 확인

## 워커 설명

### Rollup 5m Bucket Worker
- 5분 단위로 회의 내용을 버킷팅하여 요약
- LLM을 사용하여 키워드 및 요약 생성
- Redis Stream에 결과 저장

### Drift Check Worker
- 안건 체크리스트 기반 이탈 감지
- 5분 요약과 최근 발화를 분석
- OFF_TOPIC 감지 시 이벤트 발행

## 개발

서버 재시작 없이 코드 변경사항 자동 반영:

```bash
uvicorn main:app --reload
```

```bash
cd c:\binz\공통\공통깃\S14P11D207\AI\ai_api_server
uvicorn main:app --reload --host 0.0.0.0 --port 8001
uvicorn main:app --host 0.0.0.0 --port 8001

```

요약 호출 방법

일반:
```
curl -X POST "http://localhost:8000/meetings/999_test/minutes"

/meetings/{meeting_id}/minutes
```

레디스 저장 옵션 True
```
"http://localhost:8000/meetings/999_test/minutes?save=true"
```