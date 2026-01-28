import json
import redis
from dataclasses import dataclass
from typing import List, Optional

@dataclass
class Transcript:
    speaker: int
    start_cs: int
    end_cs: int
    text: str
    status: str
    ts: int

def load_transcripts_from_hash(r: redis.Redis, key: str) -> List[Transcript]:
    raw = r.hgetall(key)  # {b"-1:656": b'{"speaker":...}', ...}
    items: List[Transcript] = []

    for _, v in raw.items():
        try:
            obj = json.loads(v.decode("utf-8"))
            # 방어: 필드 없으면 스킵
            if "text" not in obj or "ts" not in obj:
                continue

            start_cs = int(obj.get("start_cs", 0))
            end_cs = int(obj.get("end_cs", start_cs))
            # 방어: end < start면 보정(또는 버림)
            if end_cs < start_cs:
                end_cs = start_cs

            items.append(
                Transcript(
                    speaker=int(obj.get("speaker", -1)),
                    start_cs=start_cs,
                    end_cs=end_cs,
                    text=str(obj.get("text", "")),
                    status=str(obj.get("status", "")),
                    ts=int(obj.get("ts")),
                )
            )
        except Exception:
            continue

    # 정렬: ts 우선, 없으면 start_cs
    items.sort(key=lambda x: (x.ts, x.start_cs))
    return items

def filter_for_analysis(items: List[Transcript]) -> List[Transcript]:
    # 지금은 active_transcription만 있는 듯한데,
    # 최소한 너무 짧은 조각/잡음 제거
    out = []
    for t in items:
        text = t.text.strip()
        if len(text) < 8:      # 너무 짧으면 의미 없음
            continue
        out.append(t)
    return out


def build_context_window(items: List[Transcript], max_chars: int = 2000) -> str:
    # 뒤에서부터 누적해서 max_chars까지만
    buf = []
    total = 0
    for t in reversed(items):
        s = t.text.strip()
        if not s:
            continue
        total += len(s)
        buf.append(s)
        if total >= max_chars:
            break
    return "\n".join(reversed(buf))


# if __name__ == "__main__":
#     r = redis.Redis(host="127.0.0.1", port=6379, decode_responses=False)
#     data = load_transcripts_from_hash(r, "stt:dev-meeting:latest")
#     data = filter_for_analysis(data)
#     print(len(data), data[-1].text if data else "EMPTY")

if __name__ == "__main__":
    r = redis.Redis(host="127.0.0.1", port=6379, decode_responses=False)

    items = load_transcripts_from_hash(r, "stt:dev-meeting:final:latest")
    items = filter_for_analysis(items)

    if not items:
        print("NO TRANSCRIPTS")
        exit(0)

    context = build_context_window(items, max_chars=2000)
    newest_text = items[-1].text

    print("===== CONTEXT WINDOW =====")
    print(context)
    print("===== NEWEST =====")
    print(newest_text)
