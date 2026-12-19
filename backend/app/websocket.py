"""
Redis Pub/Sub WebSocket hub.
- Uses Redis Pub/Sub whenever REDIS_URL is connected (multi-worker safe).
- Falls back cleanly to single-process delivery + atomic in-memory tickets
  when Redis is not yet linked (matches single-worker free-tier Render).
- Single-use ticket-based handshake — raw JWT never exposed in URL.
"""
import asyncio
import json
import logging
from typing import Dict, Optional, Set

import redis.asyncio as aioredis
from fastapi import WebSocket

from app.config import settings
from app.redis_client import consume_ws_ticket_memory, is_redis_available

logger = logging.getLogger(__name__)

TICKET_PREFIX = "ws_ticket:"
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
                )
                await self._redis.ping()
                self._pubsub = self._redis.pubsub()
                await self._pubsub.subscribe("voyago:broadcast")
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
            await self._pubsub.aclose()
        if self._redis:
            await self._redis.aclose()

    async def _deliver_local(self, uid: Optional[int], data: dict):
        targets = (
            list(self._local.get(uid, set()))
            if uid is not None
            else [ws for socks in self._local.values() for ws in list(socks)]
        )
        dead = []
        for ws in targets:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append((uid, ws))
        for uid_, ws_ in dead:
            self._evict(ws_, uid_)

    async def _reader(self):
        try:
            async for msg in self._pubsub.listen():
                if msg["type"] != "message":
                    continue
                payload = json.loads(msg["data"])
                await self._deliver_local(payload.get("uid"), payload["data"])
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
            raw = await self._redis.getdel(f"{TICKET_PREFIX}{ticket}")
            return int(raw) if raw is not None else None
        return consume_ws_ticket_memory(ticket)

    async def connect(self, websocket: WebSocket, user_id: int) -> bool:
        await websocket.accept()
        socks = self._local.setdefault(user_id, set())
        if len(socks) >= MAX_CONNS_PER_USER:
            await websocket.close(code=4003)
            return False
        socks.add(websocket)
        if self._use_redis and self._pubsub:
            await self._pubsub.subscribe(f"voyago:user:{user_id}")
        return True

    def disconnect(self, websocket: WebSocket, user_id: int):
        self._evict(websocket, user_id)

    async def send_personal_message(self, message: dict, user_id: int):
        if self._use_redis and self._redis:
            payload = json.dumps({"uid": user_id, "data": message})
            await self._redis.publish(f"voyago:user:{user_id}", payload)
        else:
            await self._deliver_local(user_id, message)

    async def broadcast(self, message: dict):
        if self._use_redis and self._redis:
            payload = json.dumps({"uid": None, "data": message})
            await self._redis.publish("voyago:broadcast", payload)
        else:
            await self._deliver_local(None, message)


manager = RedisConnectionManager()
