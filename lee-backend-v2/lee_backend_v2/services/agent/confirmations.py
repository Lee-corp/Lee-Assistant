import json
import logging
from datetime import datetime
from typing import Union, Tuple, Callable, List, Literal

from pydantic import BaseModel
from pydantic_ai import DeferredToolRequests, DeferredToolResults, ToolApproved, ToolDenied
from pydantic_ai.messages import ModelMessage, ToolCallPart, ToolReturnPart


logger = logging.getLogger(__name__)


class ConfirmationOption(BaseModel):
    tool_call_id: str
    title: str
    description: str
    choices: list[str]


class ConfirmationRequest(BaseModel):
    options: list[ConfirmationOption]


def _build_opportunity_description(args: dict) -> Tuple[str, str]:
    """Build a human-readable description from create_opportunity args."""
    opp = args.get("opportunity", args)
    name = opp.get("name", "Not specified")
    desc = opp.get("description", "No description provided.")
    client = opp.get("client_name", "Not specified")
    amount = opp.get("amount", "Not specified")
    close_date = opp.get("close_date", "Not specified")
    stage = opp.get("stage", "Not specified")
    type = opp.get("type", "Not specified")

    title = "Lee wants to create a new opportunity for you."
    description = f"""
- **Name**: {name}
- **Description**: {desc}
- **Value**: {amount}
- **Client**: {client}
- **Close date**: {close_date}
- **Stage**: {stage}
- **Type**: {type}
"""
        
    return (title, description)


def _build_reminder_description(args: dict) -> Tuple[str, str]:
    """Build a human-readable description from create_reminder args."""
    parts = []
    reminder = args.get("reminder", args)  # handle nested or flat
    title = reminder.get("title", "Set reminder")
    description = reminder.get("description", "")
    reminder_date = reminder.get("reminder_date", "")

    if description:
        parts.append(description)
    if reminder_date:
        try:
            dt = datetime.fromisoformat(reminder_date)
            parts.append(f"📅 {dt.strftime(f'%A, %B {dt.day} %Y at {dt.hour}:{dt.minute:02d}')}")
        except Exception as e:
            print(e)
            parts.append(f"📅 {reminder_date}")

    return (
        title,
        "\n —-- \n".join(parts) if parts else "Lee wants to set/update a reminder for this opportunity."
    )


_TOOL_CONFIGS: dict[str, Union[Tuple[str, str], Callable[[dict], Tuple[str, str]]]] = {
    "create_opportunity": _build_opportunity_description,
    "create_reminder": _build_reminder_description,
    "update_reminder": _build_reminder_description,
}

_DEFAULT_TITLE = "Action requested"
_DEFAULT_DESCRIPTION = "The assistant wants to perform an action. Do you approve?"


def build_confirmation(deferred: DeferredToolRequests) -> ConfirmationRequest:
    """Convert a DeferredToolRequests into a ConfirmationRequest for the frontend."""
    options: list[ConfirmationOption] = []
    for call in deferred.approvals:
        tool_config = _TOOL_CONFIGS.get(
            call.tool_name, (_DEFAULT_TITLE, _DEFAULT_DESCRIPTION)
        )
        args_json = call.args_as_dict()

        if isinstance(tool_config, Callable):
            title, description = tool_config(args_json)
        else:
            title, description = tool_config

        options.append(ConfirmationOption(
            tool_call_id=call.tool_call_id,
            title=title,
            description=description,
            choices=["Approve", "Reject"],
        ))

    return ConfirmationRequest(options=options)


# ------------------------------------------------------------------
# Universal approval handling utils
# ------------------------------------------------------------------

def handle_pending_deferred_tool_requests(
    history: List[ModelMessage],
    decisions: dict[str, bool] | None,
    default_action: Literal['approve', 'reject'] = 'reject',
) -> DeferredToolResults | None:

    # 1. Collect tool calls that were never followed by a matching return.
    unresolved_ids: set[str] = set()
    for message in history:
        for part in message.parts:
            # TODO: add case for BuiltinToolCallPart
            if isinstance(part, ToolCallPart):
                unresolved_ids.add(part.tool_call_id)
            elif isinstance(part, ToolReturnPart):
                if part.tool_call_id in unresolved_ids:
                    unresolved_ids.discard(part.tool_call_id)
                else:
                    logger.warning(
                        "ToolReturnPart (%s) without a matching unresolved ToolCallPart.",
                        part.tool_call_id,
                    )

    if not unresolved_ids:
        return None

    # 2. Resolve each pending id using the explicit decision, or fall back
    #    to the default action. Keep distinct denial reasons so the model
    #    can tell an explicit rejection apart from an implicit skip.
    approvals: dict[str, bool | ToolApproved | ToolDenied] = {}
    for tool_call_id in unresolved_ids:
        if decisions and tool_call_id in decisions:
            approvals[tool_call_id] = (
                ToolApproved() if decisions[tool_call_id]
                else ToolDenied("User rejected the action.")
            )
        else:
            approvals[tool_call_id] = (
                ToolApproved() if default_action == 'approve'
                else ToolDenied("Action was skipped by user.")
            )

    return DeferredToolResults(approvals=approvals)
