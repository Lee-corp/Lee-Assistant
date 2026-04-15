from typing import List

from .base import BaseCapability
from .single_opp import SingleOppCapability
from .create_opp import CreateOppCapability
from .reminder import ReminderCapability
from .meddic import MeddicCapability
from ..dependencies import AgentDeps
from lee_shared.core.config import get_settings


def get_capabilities() -> List[BaseCapability]:
    return [
        SingleOppCapability('default'),
        CreateOppCapability('create_opp'),
        ReminderCapability(),
        MeddicCapability('meddic_analyst'),
    ]

__all__ = ['get_capabilities']
