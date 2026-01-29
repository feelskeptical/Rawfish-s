import redis

def watch_agenda_stream(redis_url: str, meeting_code: str):
    r = redis.Redis.from_url(redis_url, decode_responses=True)
    stream_key = f"meeting:{meeting_code}:agenda:stream"

    last_id = "$"  # "$" = 지금 시점 이후로 들어오는 새 메시지만 받기
    print(f"Watching stream: {stream_key}")

    while True:
        # BLOCK 0 = 무한 대기
        resp = r.xread({stream_key: last_id}, block=0, count=10)
        # resp 형태: [(stream_key, [(id, {field: value}), ...])]

        for _stream, messages in resp:
            for msg_id, fields in messages:
                last_id = msg_id
                print(f"NEW AGENDA EVENT id={msg_id} fields={fields}")

if __name__ == "__main__":
    watch_agenda_stream("redis://localhost:6379/0", "dev-meeting")
