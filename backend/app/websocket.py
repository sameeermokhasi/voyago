"""
Redis Pub/Sub WebSocket hub (deadlock-safe).
- Subscribes ONCE in initialize() using psubscribe('voyago:user:*') + subscribe('voyago:broadcast')
  so connect() never mutates the PubSub socket concurrently with reading.
- Uses bounded timeouts (3-5s) + health_check_interval so a dropped Upstash TLS
  socket can NEVER freeze the FastAPI event loop.
- Falls back cleanly to single-process local delivery on Redis timeout/error.
"""
import asyncio
import json
from typing import Dict, Optional, Set

import redis.asyncio as aioredis
from fastapi import WebSocket

from app.config import settings
from app.redis_client import consume_ws_ticket_memory, is_redis_available

TICKET_PREFIX = "ws_ticket:"
USER_CHANNEL_PREFIX = "voyago:user:"
BROADCAST_CHANNEL = "voyago:broadcast"
MAX_CONNS_PER_USER = 3


class RedisConnectionManager:
    def __init__(self):
        self._local: Dict[int, Set[WebSocket]] = {}
        self._redis: Optional[aioredis.Redis] = None
        self._pubsub = None
        self._reader_task: Optional[asyncio.Task] = None
        self._use_redis = False

    async def initialize(self):
        if is_redis_available():
            try:
                self._redis = aioredis.from_url(
                    (settings.redis_url or "").strip(),
                    encoding="utf-8",
                    decode_responses=True,
                    socket_connect_timeout=5,
                    socket_timeout=5,
                    health_check_interval=30,
                    retry_on_timeout=True,
                )
                await asyncio.wait_for(self._redis.ping(), timeout=5.0)
                self._pubsub = self._redis.pubsub(ignore_subscribe_messages=True)
                await asyncio.wait_for(self._pubsub.subscribe(BROADCAST_CHANNEL), timeout=5.0)
                await asyncio.wait_for(self._pubsub.psubscribe(f"{USER_CHANNEL_PREFIX}*"), timeout=5.0)
                self._reader_task = asyncio.create_task(self._reader())
                self._use_redis = True
                print("--- WEBSOCKET HUB: REDIS PUB/SUB ACTIVE ---", flush=True)
                return
            except Exception as exc:
                print(
                    f"--- WARNING: REDIS PUB/SUB INIT FAILED ({type(exc).__name__}: {exc}); "
                    "using single-process WebSocket hub ---",
                    flush=True,
                )

        self._use_redis = False
        print("--- WEBSOCKET HUB: SINGLE-PROCESS IN-MEMORY FALLBACK ACTIVE ---", flush=True)

    async def shutdown(self):
        if self._reader_task:
            self._reader_task.cancel()
            try:
                await self._reader_task
            except asyncio.CancelledError:
                pass
        if self._pubsub:
            try:
                await self._pubsub.aclose()
            except Exception:
                pass
        if self._redis:
            try:
                await self._redis.aclose()
            except Exception:
                pass

    async def _deliver_local(self, uid: Optional[int], data: dict):
        targets = (
            list(self._local.get(uid, set()))
            if uid is not None
            else [ws for socks in self._local.values() for ws in list(socks)]
        )
        dead = []
        for ws in targets:
            try:
                await asyncio.wait_for(ws.send_json(data), timeout=3.0)
            except Exception:
                dead.append((uid, ws))
        for uid_, ws_ in dead:
            self._evict(ws_, uid_)

    async def _reader(self):
        try:
            while True:
                try:
                    msg = await self._pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                    if msg and msg.get("data"):
                        payload = json.loads(msg["data"])
                        await self._deliver_local(payload.get("uid"), payload["data"])
                    else:
                        await asyncio.sleep(0.05)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    print(f"--- WS READER WARN: {type(exc).__name__}: {exc} ---", flush=True)
                    await asyncio.sleep(1.0)
        except asyncio.CancelledError:
            pass

    def _evict(self, ws: WebSocket, uid: Optional[int]):
        if uid is not None and uid in self._local:
            self._local[uid].discard(ws)
            if not self._local[uid]:
                del self._local[uid]
        elif uid is None:
            for user_id, socks in list(self._local.items()):
                socks.discard(ws)
                if not socks:
                    del self._local[user_id]

    async def authenticate_ticket(self, ticket: str) -> Optional[int]:
        """Atomically consume a one-time WS ticket, return user_id or None."""
        if self._use_redis and self._redis:
            try:
                raw = await asyncio.wait_for(
                    self._redis.getdel(f"{TICKET_PREFIX}{ticket}"),
                    timeout=3.0,
                )
                if raw is not None:
                    return int(raw)
            except Exception as exc:
                print(f"--- WS TICKET WARN: {type(exc).__name__}: {exc} ---", flush=True)
        return consume_ws_ticket_memory(ticket)

    async def connect(self, websocket: WebSocket, user_id: int) -> bool:
        await websocket.accept()
        socks = self._local.setdefault(user_id, set())
        if len(socks) >= MAX_CONNS_PER_USER:
            await websocket.close(code=4003)
            return False
        socks.add(websocket)
        return True

    def disconnect(self, websocket: WebSocket, user_id: int):
        self._evict(websocket, user_id)

    async def send_personal_message(self, message: dict, user_id: int):
        if self._use_redis and self._redis:
            try:
                payload = json.dumps({"uid": user_id, "data": message})
                await asyncio.wait_for(
                    self._redis.publish(f"{USER_CHANNEL_PREFIX}{user_id}", payload),
                    timeout=3.0,
                )
                return
            except Exception as exc:
                print(f"--- WS PUBLISH WARN: {type(exc).__name__}: {exc} ---", flush=True)
        await self._deliver_local(user_id, message)

    async def broadcast(self, message: dict):
        if self._use_redis and self._redis:
            try:
                payload = json.dumps({"uid": None, "data": message})
                await asyncio.wait_for(
                    self._redis.publish(BROADCAST_CHANNEL, payload),
                    timeout=3.0,
                )
                return
            except Exception as exc:
                print(f"--- WS BROADCAST WARN: {type(exc).__name__}: {exc} ---", flush=True)
        await self._deliver_local(None, message)


manager = RedisConnectionManager()
