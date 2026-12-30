from collections import deque
import os
import threading
import time
from typing import Deque, Dict, Optional

from fastapi import HTTPException, Request, status

from backend.app.auth import AuthenticatedUser


class RateLimiter:
    """In-memory sliding-window rate limiter with bounded key storage."""

    def __init__(self, max_keys: int = 5000):
        self._max_keys = max_keys
        self._buckets: Dict[str, Deque[float]] = {}
        self._lock = threading.Lock()

    def clear(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        if limit <= 0:
            return
        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                if len(self._buckets) >= self._max_keys:
                    self._prune_locked(cutoff)
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                retry_after = max(1, int(window_seconds - (now - bucket[0])) + 1)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a moment and try again.",
                    headers={"Retry-After": str(retry_after)},
                )

            bucket.append(now)

    def _prune_locked(self, cutoff: float) -> None:
        expired_keys = [
            k for k, q in self._buckets.items() if not q or q[-1] <= cutoff
        ]
        for k in expired_keys:
            del self._buckets[k]
        while len(self._buckets) >= self._max_keys:
            oldest_key = next(iter(self._buckets))
            del self._buckets[oldest_key]


rate_limiter = RateLimiter()


def _client_identifier(request: Request, user: Optional[AuthenticatedUser]) -> str:
    if user and user.user_id:
        return f"user:{user.user_id}"
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return f"ip:{first_ip}"
    host = request.client.host if request.client else "unknown"
    return f"ip:{host}"


def enforce_rate_limit(
    scope: str,
    request: Request,
    user: Optional[AuthenticatedUser],
    env_var: str,
    default_limit: int,
    window_seconds: int = 60,
) -> None:
    try:
        limit = int(os.environ.get(env_var, str(default_limit)))
    except ValueError:
        limit = default_limit
    key = f"{scope}:{_client_identifier(request, user)}"
    rate_limiter.check(key, limit=limit, window_seconds=window_seconds)
