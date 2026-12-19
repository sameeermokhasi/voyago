"""
Unified KV / rate-limit / ticket store helper.
- Production (DEBUG=false): ALWAYS requires Redis (fails fast if unreachable).
- Local dev / tests (DEBUG=true): uses Redis if reachable, otherwise falls back
  to a thread-safe in-memory TTL store so local dev works without a Redis daemon.
"""
import logging
import threading
import time
from typing import Optional
from urllib.parse import urlparse

import redis as sync_redis

from app.config import settings

logger = logging.getLogger(__name__)


class _MemoryKV:
    def __init__(self):
        self._lock = threading.Lock()
        self._data: dict[str, tuple[str, Optional[float]]] = {}

    def _purge_expired(self, key: str):
        item = self._data.get(key)
        if item and item[1] is not None and time.monotonic() >= item[1]:
            self._data.pop(key, None)

    def get(self, key: str) -> Optional[str]:
        with self._lock:
            self._purge_expired(key)
            item = self._data.get(key)
            return item[0] if item else None

    def setex(self, key: str, ttl_seconds: int, value: str):
        with self._lock:
            self._data[key] = (str(value), time.monotonic() + ttl_seconds)

    def getdel(self, key: str) -> Optional[str]:
        with self._lock:
            self._purge_expired(key)
            item = self._data.pop(key, None)
            return item[0] if item else None

    def delete(self, key: str):
        with self._lock:
            self._data.pop(key, None)

    def incr(self, key: str) -> int:
        with self._lock:
            self._purge_expired(key)
            item = self._data.get(key)
            if item is None:
                self._data[key] = ("1", None)
                return 1
            new_val = int(item[0]) + 1
            self._data[key] = (str(new_val), item[1])
            return new_val

    def expire(self, key: str, ttl_seconds: int):
        with self._lock:
            item = self._data.get(key)
            if item:
                self._data[key] = (item[0], time.monotonic() + ttl_seconds)

    def ttl(self, key: str) -> int:
        with self._lock:
            self._purge_expired(key)
            item = self._data.get(key)
            if not item or item[1] is None:
                return -1
            return max(0, int(item[1] - time.monotonic()))

    def pipeline(self):
        return _MemoryPipeline(self)


class _MemoryPipeline:
    def __init__(self, store: _MemoryKV):
        self._store = store
        self._ops = []

    def incr(self, key: str):
        self._ops.append(("incr", key))
        return self

    def expire(self, key: str, ttl: int):
        self._ops.append(("expire", key, ttl))
        return self

    def execute(self):
        results = []
        for op in self._ops:
            if op[0] == "incr":
                results.append(self._store.incr(op[1]))
            elif op[0] == "expire":
                results.append(self._store.expire(op[1], op[2]))
        self._ops.clear()
        return results


_mem_fallback = _MemoryKV()
_sync_client = None
_redis_available: Optional[bool] = None
_lock = threading.Lock()


def _safe_redis_target(url: str) -> str:
    """Return scheme://host:port without ever exposing credentials."""
    try:
        parsed = urlparse(url)
        return f"{parsed.scheme}://{parsed.hostname}:{parsed.port or 6379}"
    except Exception:
        return "<invalid-url>"


def is_redis_available() -> bool:
    global _redis_available
    with _lock:
        if _redis_available is not None:
            return _redis_available
        try:
            url = (settings.redis_url or "").strip()
            client = sync_redis.from_url(
                url,
                decode_responses=True,
                socket_connect_timeout=5,
                socket_timeout=5,
            )
            client.ping()
            _redis_available = True
            logger.info("Redis connected at %s", _safe_redis_target(url))
        except Exception as exc:
            _redis_available = False
            print(
                f"--- REDIS CHECK FAILED ({_safe_redis_target(settings.redis_url)}): "
                f"{type(exc).__name__}: {exc} ---",
                flush=True,
            )
        return _redis_available


def get_kv():
    """Return Redis client when available; in DEBUG mode fallback to memory."""
    global _sync_client
    if is_redis_available():
        if _sync_client is None:
            _sync_client = sync_redis.from_url(
                (settings.redis_url or "").strip(),
                decode_responses=True,
                socket_connect_timeout=5,
                socket_timeout=5,
            )
        return _sync_client

    if settings.debug:
        return _mem_fallback

    raise RuntimeError(
        f"Redis is required in production (DEBUG=false) but unreachable at "
        f"{_safe_redis_target(settings.redis_url)}."
    )


def get_limiter_storage_uri() -> str:
    if is_redis_available():
        return (settings.redis_url or "").strip()
    if settings.debug:
        return "memory://"
    raise RuntimeError(
        f"Redis is required for rate limiting in production "
        f"(target: {_safe_redis_target(settings.redis_url)})."
    )


def store_ws_ticket(ticket: str, user_id: int, ttl_seconds: int = 60):
    get_kv().setex(f"ws_ticket:{ticket}", ttl_seconds, str(user_id))


def consume_ws_ticket_memory(ticket: str) -> Optional[int]:
    raw = _mem_fallback.getdel(f"ws_ticket:{ticket}")
    return int(raw) if raw is not None else None
