"""Standalone environment configuration for the weekly task digest service."""

import logging
import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

logger = logging.getLogger(__name__)

_CET_IANA_NAMES = frozenset(
    {
        "Europe/Paris",
        "Europe/Brussels",
        "Europe/Berlin",
        "Europe/Madrid",
        "Europe/Rome",
        "Europe/Amsterdam",
        "Europe/Zurich",
        "CET",
    }
)


def _last_sunday_utc(year: int, month: int) -> datetime:
    """Return the last Sunday of ``month`` at 01:00 UTC (EU DST transition)."""
    next_month = datetime(year + (month == 12), (month % 12) + 1, 1)
    last_day = next_month - timedelta(days=1)
    offset = (last_day.weekday() + 1) % 7  # Sunday == 6 -> offset 0
    return (last_day - timedelta(days=offset)).replace(hour=1, minute=0, second=0, microsecond=0)


class _CentralEuropeanTz(tzinfo):
    """Exact EU CET/CEST fallback when the container lacks system ``tzdata``."""

    def __init__(self, name: str = "Europe/Paris") -> None:
        self._name = name

    def _is_dst(self, dt: datetime | None) -> bool:
        if dt is None:
            return False
        naive_utc = dt.replace(tzinfo=None) - timedelta(hours=1)
        start = _last_sunday_utc(naive_utc.year, 3)
        end = _last_sunday_utc(naive_utc.year, 10)
        return start <= naive_utc < end

    def utcoffset(self, dt: datetime | None) -> timedelta:
        return timedelta(hours=2 if self._is_dst(dt) else 1)

    def dst(self, dt: datetime | None) -> timedelta:
        return timedelta(hours=1 if self._is_dst(dt) else 0)

    def tzname(self, dt: datetime | None) -> str:
        return "CEST" if self._is_dst(dt) else "CET"

DAY_NAMES = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int, *, min_val: int, max_val: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        value = int(raw.strip())
    except ValueError:
        logger.warning("Invalid integer for %s=%r; using default %d", name, raw, default)
        return default
    return max(min_val, min(max_val, value))


@dataclass(frozen=True)
class WeeklyDigestConfig:
    scheduler_enabled: bool = True
    day_of_week: int = 0  # 0 = Monday .. 6 = Sunday
    hour: int = 8  # 0..23 in schedule timezone
    timezone_name: str = "Europe/Paris"
    poll_seconds: int = 300
    default_enabled: bool = True
    skip_when_empty: bool = True
    manual_send_cooldown_seconds: int = 60
    manual_weekly_limit: int = 3

    @property
    def day_name(self) -> str:
        return DAY_NAMES[self.day_of_week % 7]

    def resolve_tz(self) -> tzinfo:
        try:
            return ZoneInfo(self.timezone_name)
        except (ZoneInfoNotFoundError, KeyError):
            if self.timezone_name in _CET_IANA_NAMES:
                return _CentralEuropeanTz(self.timezone_name)
            logger.warning(
                "Timezone %r not available in tzdata; falling back to UTC.",
                self.timezone_name,
            )
            return timezone.utc


def load_weekly_digest_config() -> WeeklyDigestConfig:
    return WeeklyDigestConfig(
        scheduler_enabled=_env_bool("WEEKLY_DIGEST_SCHEDULER_ENABLED", True),
        day_of_week=_env_int("WEEKLY_DIGEST_DAY_OF_WEEK", 0, min_val=0, max_val=6),
        hour=_env_int("WEEKLY_DIGEST_HOUR", 8, min_val=0, max_val=23),
        timezone_name=(os.getenv("WEEKLY_DIGEST_TIMEZONE") or "Europe/Paris").strip(),
        poll_seconds=_env_int("WEEKLY_DIGEST_POLL_SECONDS", 300, min_val=10, max_val=86400),
        default_enabled=_env_bool("WEEKLY_DIGEST_DEFAULT_ENABLED", True),
        skip_when_empty=_env_bool("WEEKLY_DIGEST_SKIP_WHEN_EMPTY", True),
        manual_send_cooldown_seconds=_env_int(
            "WEEKLY_DIGEST_MANUAL_COOLDOWN_SECONDS", 60, min_val=0, max_val=3600
        ),
        manual_weekly_limit=_env_int(
            "WEEKLY_DIGEST_MANUAL_WEEKLY_LIMIT", 3, min_val=1, max_val=100
        ),
    )
