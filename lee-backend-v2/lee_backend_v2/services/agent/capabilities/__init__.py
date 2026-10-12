from typing import List

from pydantic_ai.capabilities import AbstractCapability

from .base import BaseCapability
from .single_opp import SingleOppCapability
from .create_opp import CreateOppCapability
from .reminder import ReminderCapability
from .meddic import MeddicCapability
from .knowledge_base import KnowledgeBaseCapability
from ..dependencies import AgentDeps
from lee_shared.core.config import get_settings


def get_capabilities() -> List[AbstractCapability[AgentDeps]]:
    return [
        SingleOppCapability('default'),
        CreateOppCapability('create_opp'),
        ReminderCapability(),
        MeddicCapability('meddic_analyst'),
        KnowledgeBaseCapability(),
    ]

__all__ = ['get_capabilities']
