from typing import List

from pydantic_ai.capabilities import AbstractCapability
from pydantic_ai_summarization import ContextManagerCapability

from .single_opp import SingleOppCapability
from .create_opp import CreateOppCapability
from .reminder import ReminderCapability
from .meddic import MeddicCapability
from ..dependencies import AgentDeps
from lee_shared.core.config import get_settings


def get_capabilities() -> List[AbstractCapability]:
    return [
        ContextManagerCapability(
            max_tokens=100_000,
            compress_threshold=0.9,
            max_tool_output_tokens=5000,
            include_compact_tool=True,  # Agent gets a compact_conversation tool
        ),
        SingleOppCapability('default'),
        CreateOppCapability('create_opp'),
        ReminderCapability(),
        MeddicCapability('meddic_analyst'),
    ]

__all__ = ['get_capabilities']
