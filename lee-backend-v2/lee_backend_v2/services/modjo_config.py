import json
import os
from pathlib import Path

class ModjoConfigService:
    def __init__(self, secrets_path: str = "secrets/modjo_keys.json"):
        self.secrets_path = Path(secrets_path)
        self.keys = {}
        self._load_keys()

    def _load_keys(self):
        if self.secrets_path.exists():
            try:
                with open(self.secrets_path, "r") as f:
                    self.keys = json.load(f)
            except Exception as e:
                print(f"Error loading Modjo keys: {e}")
        else:
            print(f"Modjo keys file not found at {self.secrets_path}")

    def get_api_key(self, org_id: str | None = None) -> str | None:
        """Retrieve the Modjo API key.
        
        Looks up by org_id first (multi-tenant), then falls back to the
        global MODJOKEY env var (single-tenant / dev).
        """
        self._load_keys()
        if org_id:
            key = self.keys.get(org_id)
            if key:
                return key
        # Fallback: global key from environment
        return os.getenv("MODJOkey") or os.getenv("MODJOKEY") or os.getenv("MODJO_API_KEY")


modjo_config_service = ModjoConfigService()
