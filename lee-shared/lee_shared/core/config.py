import os
from dotenv import load_dotenv, find_dotenv
from .settings import Settings, default_settings


settings: Settings|None = None


# The reason why we set the default values here, is because we want to keep
# the pydantic check for the secrets without having to specify a default value for them
def set_default_env(key: str, value: str):
    upper_key = key.upper()

    os.environ.setdefault(key, os.getenv(key, os.getenv(upper_key, value)))

def set_default_settings(defaults: dict, prefix: str|None = None):
    prefix_key = f"{prefix}_" if prefix else ""
    for key, val in defaults.items():
        if isinstance(val, dict):
            set_default_settings(val, key)
        else:
            set_default_env(prefix_key + key, val)


def load_settings() -> Settings:
    global settings

    if settings:
        return settings

    # Load env variables
    load_dotenv(dotenv_path=find_dotenv(usecwd=True))

    # set default variables
    set_default_settings(default_settings)

    # Init settings
    settings = Settings()  # type: ignore[missing-argument]

    return settings

def get_settings() -> Settings:
    global settings

    if not settings:
        raise RuntimeError("Settings not loaded. Call load_settings() first.")

    return settings
