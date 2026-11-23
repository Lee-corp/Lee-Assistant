"""In-process asyncio scheduler for the weekly task digest batch job."""

import asyncio
import logging
from datetime import datetime, timezone

from lee_backend_v2.services.weekly_digest.config import (
    WeeklyDigestConfig,
    load_weekly_digest_config,
)
from lee_backend_v2.services.weekly_digest.service import run_weekly_digest_batch

logger = logging.getLogger(__name__)


def is_within_send_window(now_utc: datetime, config: WeeklyDigestConfig) -> bool:
    """Return True when local time is on the scheduled weekday at or after the target hour.

    Staying open for the remainder of the scheduled weekday (rather than a single
    minute) guarantees recovery if the server restarts right around the trigger
    time, while ``weekly_digest_logs`` deduplication prevents duplicate sends.
    """
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)
    local_now = now_utc.astimezone(config.resolve_tz())
    return local_now.weekday() == config.day_of_week and local_now.hour >= config.hour


async def _scheduler_loop(config: WeeklyDigestConfig) -> None:
    logger.info(
        "Weekly digest scheduler started (day=%s, hour=%02d:00, tz=%s, poll=%ds)",
        config.day_name,
        config.hour,
        config.timezone_name,
        config.poll_seconds,
    )
    while True:
        try:
            now_utc = datetime.now(timezone.utc)
            if is_within_send_window(now_utc, config):
                await run_weekly_digest_batch(now_utc=now_utc, config=config)
        except asyncio.CancelledError:
            logger.info("Weekly digest scheduler cancelled.")
            raise
        except Exception:
            logger.exception("Weekly digest scheduler tick failed; will retry next poll.")

        await asyncio.sleep(config.poll_seconds)


def start_weekly_digest_scheduler(
    config: WeeklyDigestConfig | None = None,
) -> asyncio.Task | None:
    cfg = config or load_weekly_digest_config()
    if not cfg.scheduler_enabled:
        logger.info("Weekly digest scheduler disabled via WEEKLY_DIGEST_SCHEDULER_ENABLED.")
        return None
    return asyncio.create_task(_scheduler_loop(cfg), name="weekly-digest-scheduler")


async def stop_weekly_digest_scheduler(task: asyncio.Task | None) -> None:
    if task is None:
        return
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
