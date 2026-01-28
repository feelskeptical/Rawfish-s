# redis_client.py
import redis.asyncio as redis

class RedisClient:
    def __init__(self, host="localhost", port=6379, db=0):
         # decode_responses=True => 한글이 문자열로 다룸(환경에 따라 출력은 깨질 수 있음)
        self.r = redis.Redis(host=host, port=port, db=db, decode_responses=True)

    async def ping(self) -> bool:
        return bool(await self.r.ping())

    async def xadd(self, stream_key: str, fields: dict, maxlen: int | None = None):
        # MAXLEN ~ N 형태(근사 trimming)로 메모리 폭발 방지 가능
        if maxlen is None:
            return await self.r.xadd(stream_key, fields)
        return await self.r.xadd(stream_key, fields, maxlen=maxlen, approximate=True)

    async def hset(self, key: str, field: str, value: str) -> int:
        return int(await self.r.hset(key, field, value))

    async def hgetall(self, key: str) -> dict:
        return await self.r.hgetall(key)

    async def hlen(self, key: str) -> int:
        return int(await self.r.hlen(key))