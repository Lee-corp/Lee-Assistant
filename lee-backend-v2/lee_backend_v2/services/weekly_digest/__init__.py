"""Standalone weekly task summary email service.

Designed to stay decoupled from existing services:
- Reads reminder/task data via ``lee_backend_v2.services.reminder.get_reminders_for_user``
  without modifying it.
- Reuses the existing noreply Gmail configuration (``settings.email.token_path`` and
  ``settings.email.from_address``) via its own self-contained mailer.
- Persists preferences and send logs in its own tables.
"""

from lee_backend_v2.services.weekly_digest.config import (
    WeeklyDigestConfig,
    load_weekly_digest_config,
)
from lee_backend_v2.services.weekly_digest.scheduler import (
    start_weekly_digest_scheduler,
    stop_weekly_digest_scheduler,
)

__all__ = [
    "WeeklyDigestConfig",
    "load_weekly_digest_config",
    "start_weekly_digest_scheduler",
    "stop_weekly_digest_scheduler",
]
