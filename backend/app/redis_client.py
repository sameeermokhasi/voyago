"""
Unified KV / rate-limit / ticket store helper.
- Uses Redis whenever REDIS_URL is configured and reachable.
- If Redis is unreachable (e.g., local dev or single-worker free-tier Render
  before REDIS_URL is linked), logs a loud warning and falls back to a
  thread-safe in-memory TTL store so single-worker deployments stay online
  while still enforcing rate limits, lockouts, OTP limits, and single-use WS tickets.
  NOTE: Multi-worker / multi-instance deployments MUST link a shared Redis (e.g. Upstash).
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
        parsed = urlparse((url or "").strip())
        return f"{parsed.scheme}://{parsed.hostname}:{parsed.port or 6379}"
    except Exception:
        return "<invalid-url>"


def is_redis_available() -> bool:
    global _redis_available
    with _lock:
        if _redis_available is not None:
            return _redis_available
        url = (settings.redis_url or "").strip()
        if not url:
            _redis_available = False
            print(
                "--- WARNING: REDIS_URL not set; using single-process in-memory fallback. "
                "Link Upstash REDIS_URL for shared state across restarts/workers. ---",
                flush=True,
            )
            return False
        try:
            client = sync_redis.from_url(
                url,
                decode_responses=True,
                socket_connect_timeout=5,
                socket_timeout=5,
                health_check_interval=30,
                retry_on_timeout=True,
            )
            client.ping()
            _redis_available = True
            print(f"--- REDIS CONNECTED ({_safe_redis_target(url)}) ---", flush=True)
        except Exception as exc:
            _redis_available = False
            print(
                f"--- WARNING: REDIS UNREACHABLE ({_safe_redis_target(url)}): "
                f"{type(exc).__name__}: {exc}. Falling back to single-process in-memory store. ---",
                flush=True,
            )
        return _redis_available


def redis_mode() -> str:
    return "redis" if is_redis_available() else "in_memory_fallback"


def get_kv():
    """Return Redis client when reachable; otherwise thread-safe in-memory fallback."""
    global _sync_client
    if is_redis_available():
        if _sync_client is None:
            _sync_client = sync_redis.from_url(
                (settings.redis_url or "").strip(),
                decode_responses=True,
                socket_connect_timeout=5,
                socket_timeout=5,
                health_check_interval=30,
                retry_on_timeout=True,
            )
        return _sync_client
    return _mem_fallback


def get_limiter_storage_uri() -> str:
    if is_redis_available():
        return (settings.redis_url or "").strip()
    return "memory://"


def store_ws_ticket(ticket: str, user_id: int, ttl_seconds: int = 60):
    get_kv().setex(f"ws_ticket:{ticket}", ttl_seconds, str(user_id))


def consume_ws_ticket_memory(ticket: str) -> Optional[int]:
    raw = _mem_fallback.getdel(f"ws_ticket:{ticket}")
    return int(raw) if raw is not None else None
