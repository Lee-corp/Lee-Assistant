import re
import logging
from typing import Optional, Literal

from sqlalchemy import select, desc, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from lee_shared.models import SystemPrompt, User

logger = logging.getLogger(__name__)

SEMVER_REGEX = r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$"


def bump_version(current_version: str, bump: Literal['patch', 'minor', 'major']) -> str:
    matched = re.match(SEMVER_REGEX, current_version)

    if not matched:
        raise ValueError(f"Version '{current_version}' must follow semantic versioning format.")

    major, minor, patch = map(int, [matched.group(1), matched.group(2), matched.group(3)])
    if bump == 'patch':
        patch += 1
    elif bump == 'minor':
        minor += 1
        patch = 0
    elif bump == 'major':
        major += 1
        minor = 0
        patch = 0
    else:
        raise ValueError("Bump must be 'patch', 'minor', or 'major'")
    return f"{major}.{minor}.{patch}"


async def get_prompt_names(db: AsyncSession) -> list[dict]:
    result = await db.execute(
        select(SystemPrompt.name)
        .group_by(SystemPrompt.name)
        .order_by(SystemPrompt.name)
    )
    rows = result.all()
    return [{"name": row[0]} for row in rows]


async def get_all_prompts(db: AsyncSession, name: str) -> list[SystemPrompt]:
    result = await db.execute(
        select(SystemPrompt)
        .options(selectinload(SystemPrompt.author))
        .where(SystemPrompt.name == name)
        .order_by(desc(SystemPrompt.created_at))
    )
    return list(result.scalars().all())


async def get_latest_version(db: AsyncSession, name: str) -> str | None:
    result = await db.execute(
        select(SystemPrompt.version)
        .where(SystemPrompt.name == name)
        .order_by(desc(SystemPrompt.created_at))
        .limit(1)
    )
    row = result.scalar_one_or_none()
    return row


async def get_prompt_for_version(db: AsyncSession, name: str, version: str) -> SystemPrompt:
    result = await db.execute(
        select(SystemPrompt)
        .options(selectinload(SystemPrompt.author))
        .where(SystemPrompt.name == name, SystemPrompt.version == version)
    )
    prompt = result.scalar_one_or_none()

    if not prompt:
        raise Exception(f"No prompt of version '{version}' for prompt '{name}'")

    logger.info(f"Using prompt '{name}' of version '{prompt.version}'")
    return prompt


# TODO: replace is_active with assigned_instances logic
# async def get_prompt_for_instance(db: AsyncSession, name: str, instance: str) -> SystemPrompt:
#     ...
#
# async def unassign_instance_from_prompt(db: AsyncSession, name: str, instance: str | list[str]) -> bool:
#     ...
#
# async def assign_instance_to_prompt(db: AsyncSession, name: str, version: str, instance: str | list[str]) -> bool:
#     ...


async def get_active_prompt(db: AsyncSession, name: str) -> SystemPrompt:
    result = await db.execute(
        select(SystemPrompt)
        .options(selectinload(SystemPrompt.author))
        .where(SystemPrompt.name == name, SystemPrompt.is_active == True)
    )
    prompt = result.scalar_one_or_none()

    if not prompt:
        raise Exception(f"No active prompt version for prompt '{name}'")

    logger.info(f"Using active prompt '{name}' v{prompt.version}")
    return prompt


async def set_active_prompt(db: AsyncSession, name: str, version: str) -> SystemPrompt:
    # Deactivate all versions of this prompt
    await db.execute(
        update(SystemPrompt)
        .where(SystemPrompt.name == name)
        .values(is_active=False)
    )

    # Activate the specified version
    result = await db.execute(
        select(SystemPrompt)
        .options(selectinload(SystemPrompt.author))
        .where(SystemPrompt.name == name, SystemPrompt.version == version)
    )
    prompt = result.scalar_one_or_none()

    if not prompt:
        raise Exception(f"No prompt of version '{version}' for prompt '{name}'")

    prompt.is_active = True
    await db.flush()

    logger.info(f"Set prompt '{name}' v{version} as active")
    return prompt


async def update_prompt(
    db: AsyncSession,
    name: str,
    bump: Literal['patch', 'minor', 'major'],
    content: str,
    author: Optional[User] = None,
    change_notes: Optional[str] = None,
    is_active: bool = False,
    # TODO: replace is_active with assigned_instances support
    # assigned_instances: Optional[list[str]] = None,
) -> SystemPrompt:
    latest_version = await get_latest_version(db, name) or "0.0.0"
    new_version = bump_version(latest_version, bump)

    # TODO: replace is_active with assigned_instances deduplication logic
    # if assigned_instances:
    #     for instance in assigned_instances:
    #         await unassign_instance_from_prompt(db, name, instance)

    if is_active:
        # Deactivate all other versions of this prompt
        await db.execute(
            update(SystemPrompt)
            .where(SystemPrompt.name == name)
            .values(is_active=False)
        )

    new_prompt = SystemPrompt(
        name=name,
        version=new_version,
        content=content,
        bump=bump,
        author=author,
        change_notes=change_notes,
        is_active=is_active,
    )

    db.add(new_prompt)
    await db.flush()

    logger.info(f"Inserted prompt '{name}' v{new_version}")
    return new_prompt
