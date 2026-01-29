import time
from datetime import datetime
import redis

def push_agendas_every_10m(
    redis_url: str,
    meeting_code: str,
    agendas: list[str],
    interval_sec: int = 600,   # 10분 = 600초
):
    r = redis.Redis.from_url(redis_url, decode_responses=True)

    now_agenda_key = f"meeting:{meeting_code}:now_agenda"
    agenda_stream_key = f"meeting:{meeting_code}:agenda:stream"

    idx = 0
    # for _ in range(len(agendas)):
    while True:
        agenda = agendas[idx % len(agendas)]
        idx += 1

        # 1) "현재 안건" 저장
        r.set(now_agenda_key, agenda)

        # 2) (권장) Stream에도 기록 남기기: 새 안건 이벤트처럼 쓸 수 있음
        r.xadd(agenda_stream_key, {
            "agenda": agenda,
            "ts": int(time.time()),
            "iso": datetime.now().isoformat(timespec="seconds"),
        })

        print(f"[{datetime.now().isoformat(timespec='seconds')}] SET {now_agenda_key} = {agenda}")
        time.sleep(interval_sec)

if __name__ == "__main__":
    agendas = [
        "오프닝 / 오늘 목표 공유",
        "지난주 액션 아이템 점검",
        "이번 주 개발 진행 상황",
        "리스크/이슈 논의",
        "다음 액션 결정 & 마무리",
    ]

    push_agendas_every_10m(
        redis_url="redis://localhost:6379/0",
        meeting_code="dev-meeting",
        agendas=agendas,
        interval_sec=10,  # 테스트는 10초로 돌려봐라. 실전은 600
    )
