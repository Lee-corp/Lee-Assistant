from __future__ import annotations

from pydantic import BaseModel
from pydantic_ai import DeferredToolRequests


class ConfirmationOption(BaseModel):
    tool_call_id: str
    title: str
    description: str
    choices: list[str]


class ConfirmationRequest(BaseModel):
    options: list[ConfirmationOption]


_TOOL_DESCRIPTIONS: dict[str, tuple[str, str]] = {
    "create_opportunity": (
        "Create opportunity",
        "Lee wants to create a new opportunity.",
    ),
}

_DEFAULT_TITLE = "Action requested"
_DEFAULT_DESCRIPTION = "The assistant wants to perform an action. Do you approve?"


def build_confirmation(deferred: DeferredToolRequests) -> ConfirmationRequest:
    """Convert a DeferredToolRequests into a ConfirmationRequest for the frontend."""
    options: list[ConfirmationOption] = []
    for call in deferred.approvals:
        title, description = _TOOL_DESCRIPTIONS.get(
            call.tool_name, (_DEFAULT_TITLE, _DEFAULT_DESCRIPTION)
        )
        options.append(ConfirmationOption(
            tool_call_id=call.tool_call_id,
            title=title,
            description=description,
            choices=["Approve", "Reject"],
        ))

    return ConfirmationRequest(options=options)
