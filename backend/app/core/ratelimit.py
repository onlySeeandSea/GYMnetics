"""In-memory sliding-window rate limiter for login and registration.

Keeps counts per key in this process. That is enough for a single API process (the modular monolith); with several
workers or servers, put the limiter in a shared store such as Redis (noted in KNOWN_LIMITATIONS).
"""

import threading
import time
from collections import deque


class RateLimiter:
    def __init__(self, limit: int, window_seconds: float, clock=time.monotonic):
        self.limit, self.window, self.clock = limit, window_seconds, clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        q = self._hits.setdefault(key, deque())
        while q and q[0] <= now - self.window:
            q.popleft()
        return q

    def retry_after(self, key: str) -> int:
        """Seconds until `key` may try again, or 0 if it is under the limit (always 0 when limits are turned off)."""
        from app.core.config import get_settings
        if not get_settings().rate_limits_enabled:
            return 0
        with self._lock:
            now = self.clock()
            q = self._prune(key, now)
            if len(q) < self.limit:
                return 0
            return max(1, int(q[0] + self.window - now) + 1)

    def hit(self, key: str) -> None:
        with self._lock:
            now = self.clock()
            self._prune(key, now).append(now)
            if len(self._hits) > 50_000:  # bound memory under abuse: drop empty keys
                for k in [k for k, v in self._hits.items() if not v]:
                    del self._hits[k]

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


# 5 failed sign-ins per email per 15 minutes. Per-address limits are looser because mobile carriers (common in the
# Philippines) put many people behind one shared IP address: 50 failed sign-ins per 15 minutes, 30 new accounts per hour.
login_failures_by_email = RateLimiter(5, 15 * 60)
login_failures_by_ip = RateLimiter(50, 15 * 60)
registrations_by_ip = RateLimiter(30, 60 * 60)


def reset_all() -> None:
    for limiter in (login_failures_by_email, login_failures_by_ip, registrations_by_ip):
        limiter.clear()
