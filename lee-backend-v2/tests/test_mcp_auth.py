import pytest

from lee_shared.core.settings import McpSettings

from lee_backend_v2.mcp.auth import McpAuthNotConfigured, build_auth


def test_builds_google_provider_when_configured():
    auth = build_auth(
        McpSettings(
            google_client_id="client-id",
            google_client_secret="client-secret",
            public_base_url="https://api.example.com/v2/mcp",
            jwt_signing_key="x" * 32,
        )
    )

    # GoogleProvider is FastMCP's OAuth proxy for non-DCR providers.
    assert type(auth).__name__ == "GoogleProvider"


def test_builds_static_verifier_for_dev_tokens():
    auth = build_auth(
        McpSettings(
            dev_tokens='{"tok": {"client_id": "dev", "scopes": ["openid"], "email": "a@b.com"}}'
        )
    )

    assert type(auth).__name__ == "StaticTokenVerifier"


def test_raises_when_unconfigured():
    with pytest.raises(McpAuthNotConfigured):
        build_auth(McpSettings())


def test_invalid_dev_tokens_json_raises():
    with pytest.raises(McpAuthNotConfigured):
        build_auth(McpSettings(dev_tokens="not-json"))
