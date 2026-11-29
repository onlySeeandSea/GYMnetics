"""Per-user daily usage counters for paid features."""

import threading


class DailyCounter:
    """Paid AI calls per user per UTC day. In-process, like the sign-in limiter (see D33)."""

    def __init__(self):
        self._lock = threading.Lock()
        self._counts: dict[tuple[str, str], int] = {}

    def used(self, user_id: str, day: str) -> int:
        return self._counts.get((user_id, day), 0)

    def take(self, user_id: str, day: str, limit: int) -> bool:
        with self._lock:
            n = self._counts.get((user_id, day), 0)
            if limit and n >= limit:
                return False
            self._counts = {k: v for k, v in self._counts.items() if k[1] == day}  # drop old days
            self._counts[(user_id, day)] = n + 1
            return True

    def give_back(self, user_id: str, day: str) -> None:
        with self._lock:
            if self._counts.get((user_id, day), 0) > 0:
                self._counts[(user_id, day)] -= 1

    def reset(self) -> None:
        with self._lock:
            self._counts.clear()
