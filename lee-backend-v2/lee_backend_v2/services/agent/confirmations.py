from __future__ import annotations

import json
from pydantic import BaseModel
from pydantic_ai import DeferredToolRequests


class ConfirmationOption(BaseModel):
    tool_call_id: str
    title: str
    description: str
    choices: list[str]


class ConfirmationRequest(BaseModel):
    options: list[ConfirmationOption]


_TOOL_CONFIGS: dict[str, tuple[str, str]] = {
    "create_opportunity": (
        "Create opportunity",
        "Lee wants to create a new opportunity in your CRM.",
    ),
    "create_reminder": (
        "Set reminder",
        "Lee wants to set a reminder for this opportunity.",
    ),
    "update_reminder": (
        "Update reminder",
        "Lee wants to update an existing reminder.",
    ),
}

_DEFAULT_TITLE = "Action requested"
_DEFAULT_DESCRIPTION = "The assistant wants to perform an action. Do you approve?"

# TODO: to be refactored so to avoid dry and hard coding
def _build_reminder_description(args: dict) -> str:
    """Build a human-readable description from create_reminder args."""
    parts = []
    reminder = args.get("reminder", args)  # handle nested or flat
    title = reminder.get("title", "")
    description = reminder.get("description", "")
    reminder_date = reminder.get("reminder_date", "")

    if title:
        parts.append(f"**{title}**")
    if description:
        parts.append(description)
    if reminder_date:
        try:
            from datetime import datetime
            dt = datetime.fromisoformat(reminder_date)
            parts.append(f"📅 {dt.strftime(f'%A, %B {dt.day} %Y at {dt.hour}:{dt.minute:02d}')}")
        except Exception:
            parts.append(f"📅 {reminder_date}")

    return " — ".join(parts) if parts else "Lee wants to set a reminder for this opportunity."


def _build_opportunity_description(args: dict) -> str:
    """Build a human-readable description from create_opportunity args."""
    opp = args.get("opportunity", args)
    name = opp.get("name", "")
    client = opp.get("client_name", "")
    amount = opp.get("amount", "")
    
    parts = []
    if name:
        parts.append(f"**{name}**")
    if client:
        parts.append(f"for {client}")
    if amount:
        parts.append(f"(${amount})")
        
    return " ".join(parts) if parts else "Lee wants to create a new opportunity."


def _build_description(tool_name: str, args_json: str | None) -> str:
    """Build a rich description using actual tool arguments where possible."""
    _, default_desc = _TOOL_CONFIGS.get(tool_name, (_DEFAULT_TITLE, _DEFAULT_DESCRIPTION))
    if not args_json:
        return default_desc
    try:
        args = json.loads(args_json)
    except Exception:
        return default_desc

    if tool_name in ["create_reminder", "update_reminder"]:
        return _build_reminder_description(args)
    if tool_name == "create_opportunity":
        return _build_opportunity_description(args)
    return default_desc


def build_confirmation(deferred: DeferredToolRequests) -> ConfirmationRequest:
    """Convert a DeferredToolRequests into a ConfirmationRequest for the frontend."""
    options: list[ConfirmationOption] = []
    for call in deferred.approvals:
        title, _ = _TOOL_CONFIGS.get(
            call.tool_name, (_DEFAULT_TITLE, _DEFAULT_DESCRIPTION)
        )
        args_json = getattr(call, "args_json", None) or getattr(call, "args", None)
        if isinstance(args_json, dict):
            args_json = json.dumps(args_json)
        description = _build_description(call.tool_name, args_json)
        options.append(ConfirmationOption(
            tool_call_id=call.tool_call_id,
            title=title,
            description=description,
            choices=["Approve", "Reject"],
        ))

    return ConfirmationRequest(options=options)
