import time
from datetime import datetime
import redis

def push_agendas_every_10m(
    redis_url: str,
    meeting_code: str,
    agendas: list[str],

):
    r = redis.Redis.from_url(redis_url, decode_responses=True)

    now_agenda_key = f"meeting:{meeting_code}:now_agenda"
    agenda_stream_key = f"meeting:{meeting_code}:agenda:stream"

    idx = 0
    while True:
    # for i in range(len(agendas)):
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
        # if i == 0:
        #     time.sleep()
        # elif i == 1:
        #     time.sleep(347)
        # elif i == 2:
        #     time.sleep(352)
        # elif i == 3:
        #     time.sleep(311)
        # elif i == 4:
        #     time.sleep(267)
        time.sleep(5)  # 10분 대기
            

if __name__ == "__main__":
    agendas = [
        "안건 이탈 감지의 정의 합의",
        "약함/중간/강함 3단계 기준 수립",
        "Redis Stream 기반 실시간 처리 흐름 설계",
        "토픽/키워드/유사도 조합 방식 결정",
        "경고(알림) UX 및 트리거 조건 결정",
        "테스트 시나리오 및 평가 지표 확정"
    ]

    push_agendas_every_10m(
        redis_url="redis://localhost:6379/0",
        meeting_code="dev-meeting",
        agendas=agendas,

    )
