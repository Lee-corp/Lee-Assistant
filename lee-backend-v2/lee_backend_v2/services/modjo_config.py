import json
import logging
import os

from pathlib import Path
from lee_shared.core.config import get_settings


logger = logging.getLogger(__name__)

class ModjoConfigService:
    def __init__(self):
        self.secrets_path = Path(get_settings().modjo_secrets_path)
        self.keys = {}
        self._load_keys()

    def _load_keys(self):
        if self.secrets_path.exists():
            try:
                with open(self.secrets_path, "r") as f:
                    self.keys = json.load(f)
            except Exception as e:
                logger.error(f"Error loading Modjo keys: {e}")
        else:
            logger.error(f"Modjo keys file not found at {self.secrets_path}")

    def get_api_key(self, org_id: str | None = None) -> str | None:
        """Retrieve the Modjo API key.
        
        Looks up by org_id first (multi-tenant)
        """
        self._load_keys()
        if org_id:
            key = self.keys.get(org_id)
            if key:
                return key

_modjo_config_service = None

def get_modjo_config_service() -> ModjoConfigService:
    global _modjo_config_service
    if _modjo_config_service is None:
        _modjo_config_service = ModjoConfigService()
    return _modjo_config_service
