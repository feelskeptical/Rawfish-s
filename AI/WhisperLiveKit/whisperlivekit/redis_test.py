import asyncio
from redis_client import RedisClient

async def main():
    client = RedisClient()
    result = await client.ping()
    print("Redis ping:", result)

asyncio.run(main())