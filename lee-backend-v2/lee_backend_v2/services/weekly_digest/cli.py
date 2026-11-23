"""Standalone CLI runner for manual, dry-run, or cron-driven weekly digest execution.

Usage:
    uv --directory lee-backend-v2 run python -m lee_backend_v2.services.weekly_digest.cli --dry-run
    uv --directory lee-backend-v2 run python -m lee_backend_v2.services.weekly_digest.cli --user-id <uuid> --force
"""

import argparse
import asyncio
import json
import logging

from lee_backend_v2.services.weekly_digest.service import (
    run_weekly_digest_batch,
    send_digest_for_user,
)
from lee_shared.core.config import load_settings
from lee_shared.core.database import connect_db, disconnect_db


async def _main(args: argparse.Namespace) -> None:
    settings = load_settings()
    connect_db(str(settings.db))
    try:
        if args.user_id:
            outcome = await send_digest_for_user(
                args.user_id,
                dry_run=args.dry_run,
                force=args.force,
                is_manual=args.force,
            )
            print(json.dumps(outcome.to_dict(), indent=2))
        else:
            summary = await run_weekly_digest_batch(
                dry_run=args.dry_run,
                force=args.force,
            )
            print(json.dumps(summary, indent=2))
    finally:
        await disconnect_db()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description="Run Lee Assistant weekly task summary emails.")
    parser.add_argument("--user-id", help="Send only for a specific user UUID.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Compute task counts without sending emails or writing delivery logs.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Bypass deduplication / cooldown checks.",
    )
    args = parser.parse_args()
    asyncio.run(_main(args))


if __name__ == "__main__":
    main()
