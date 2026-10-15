import json
from types import SimpleNamespace

import pytest

from lee_shared.core.settings import McpSettings

from lee_backend_v2.services.mcp.auth import (
    McpAuthNotConfigured,
    _build_client_storage,
    build_auth,
    load_google_client_credentials,
    mcp_auth_mode,
    mcp_public_base_url,
)


def _settings(
    mcp=None,
    credentials_path="google_oauth_credentials.json",
    secret="s" * 32,
    app_url="https://api.example.com/v2",
    app_env="dev",
):
    return SimpleNamespace(
        mcp=mcp or McpSettings(),
        google_oauth=SimpleNamespace(credentials_path=credentials_path),
        session=SimpleNamespace(secret=secret),
        app_url=app_url,
        app_env=app_env,
    )


def _write_credentials(tmp_path, payload):
    path = tmp_path / "google_oauth_credentials.json"
    path.write_text(json.dumps(payload))
    return str(path)


def test_public_base_url_is_derived_from_app_url():
    assert (
        mcp_public_base_url(_settings(app_url="https://api.example.com/v2/"))
        == "https://api.example.com/v2/mcp"
    )


def test_builds_google_provider_from_shared_credentials(tmp_path):
    creds = _write_credentials(
        tmp_path, {"web": {"client_id": "cid", "client_secret": "sec"}}
    )

    auth = build_auth(_settings(credentials_path=creds))

    # GoogleProvider is FastMCP's OAuth proxy for non-DCR providers.
    assert type(auth).__name__ == "GoogleProvider"


def test_load_credentials_supports_installed_section(tmp_path):
    creds = _write_credentials(
        tmp_path, {"installed": {"client_id": "cid", "client_secret": "sec"}}
    )

    assert load_google_client_credentials(creds) == ("cid", "sec")


def test_builds_static_verifier_for_dev_tokens():
    auth = build_auth(
        _settings(
            mcp=McpSettings(
                dev_tokens=(
                    '{"tok": {"client_id": "dev", "scopes": ["openid"], '
                    '"email": "a@b.com"}}'
                )
            )
        )
    )

    assert type(auth).__name__ == "StaticTokenVerifier"


def test_raises_when_credentials_missing(tmp_path):
    with pytest.raises(McpAuthNotConfigured):
        build_auth(_settings(credentials_path=str(tmp_path / "nope.json")))


def test_invalid_dev_tokens_json_raises():
    with pytest.raises(McpAuthNotConfigured):
        build_auth(_settings(mcp=McpSettings(dev_tokens="not-json")))


def test_client_storage_reuses_the_database():
    class _Db:
        def __str__(self) -> str:
            return "postgresql+asyncpg://u:p@localhost:5432/lee"

    settings = _settings()
    settings.db = _Db()

    storage = _build_client_storage(settings)

    # Encrypted, shared storage so OAuth state survives restarts/replicas.
    assert storage is not None


def test_client_storage_absent_without_database():
    assert _build_client_storage(_settings()) is None


def test_mcp_auth_mode_reflects_dev_tokens():
    assert mcp_auth_mode(_settings(mcp=McpSettings(dev_tokens="{}"))) == "dev-token"
    assert mcp_auth_mode(_settings()) == "oauth"


def test_dev_tokens_ignored_in_production(tmp_path):
    creds = _write_credentials(
        tmp_path, {"web": {"client_id": "cid", "client_secret": "sec"}}
    )
    settings = _settings(
        mcp=McpSettings(dev_tokens='{"tok": {"client_id": "dev", "scopes": ["openid"]}}'),
        credentials_path=creds,
        app_env="prod",
    )

    auth = build_auth(settings)

    # A stray MCP_DEV_TOKENS must not enable static tokens in production.
    assert type(auth).__name__ == "GoogleProvider"
    assert mcp_auth_mode(settings) == "oauth"
