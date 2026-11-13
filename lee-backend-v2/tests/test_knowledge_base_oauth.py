from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from lee_shared.core.config import load_settings
from lee_shared.services.knowledge_base import oauth
from lee_backend_v2.services.knowledge_base import builder

load_settings()


def _client(**overrides):
    values = dict(
        knowledge_base_id="kb-1",
        server_url="https://mcp.example.com/mcp",
        issuer="https://auth.example.com",
        authorization_endpoint="https://auth.example.com/authorize",
        token_endpoint="https://auth.example.com/token",
        registration_endpoint=None,
        revocation_endpoint=None,
        client_id="client-1",
        client_secret_encrypted=None,
        token_endpoint_auth_method="none",
        scopes=["read"],
        extra_authorization_params={},
        metadata_json={},
    )
    values.update(overrides)
    return SimpleNamespace(**values)


def _config(**auth):
    return {
        "url": "https://mcp.example.com/mcp",
        "auth": {"type": "oauth", **auth},
    }


def test_is_oauth_config():
    assert oauth.is_oauth_config(_config()) is True
    assert oauth.is_oauth_config({"url": "https://x", "auth": {"type": "none"}}) is False
    assert oauth.is_oauth_config({"url": "https://x"}) is False


def test_state_roundtrip_and_tamper():
    state = oauth.encode_state(
        user_id="user-1",
        knowledge_base_id="kb-1",
        ext_id="ext-1",
        code_verifier="verifier",
    )
    payload = oauth.decode_state(state)
    assert payload["sub"] == "user-1"
    assert payload["kb"] == "kb-1"
    assert payload["ext"] == "ext-1"
    assert payload["verifier"] == "verifier"

    with pytest.raises(oauth.McpOAuthNotConfigured):
        oauth.decode_state(state + "x")


def test_authorization_url_contains_pkce_resource_and_extra_params():
    config = _config(extra_authorization_params={"access_type": "offline"})
    verifier, challenge = oauth.generate_pkce()
    url = oauth.build_authorization_url(
        _client(), state="state-1", code_verifier=verifier, config=config
    )

    assert "response_type=code" in url
    assert "code_challenge=" + challenge in url
    assert "code_challenge_method=S256" in url
    assert "resource=https%3A%2F%2Fmcp.example.com%2Fmcp" in url
    assert "access_type=offline" in url
    assert "scope=read" in url


def _integration(config, name="Gmail"):
    return SimpleNamespace(
        id="kb-1",
        name=name,
        provider_type="mcp",
        config=config,
    )


async def test_builder_skips_oauth_without_user_id():
    integration = _integration(_config())
    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)

    assert toolsets == []


async def test_builder_skips_unconnected_oauth():
    integration = _integration(_config())
    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        with patch.object(
            builder,
            "has_connection",
            new=AsyncMock(return_value=False),
        ):
            toolsets = await builder.build_knowledge_base_toolsets(
                object(), "org-1", None, "user-1"
            )

    assert toolsets == []


async def test_builder_attaches_oauth_auth_object():
    integration = _integration(_config())
    captured = {}

    def _fake_build(config, auth=None):
        captured["auth"] = auth
        from pydantic_ai import FunctionToolset

        return FunctionToolset()

    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        with patch.object(
            builder,
            "has_connection",
            new=AsyncMock(return_value=True),
        ):
            with patch.object(builder, "build_mcp_toolset", side_effect=_fake_build):
                toolsets = await builder.build_knowledge_base_toolsets(
                    object(), "org-1", None, "user-1"
                )

    assert len(toolsets) == 1
    from lee_backend_v2.services.knowledge_base.oauth_auth import McpOAuthAuth

    assert isinstance(captured["auth"], McpOAuthAuth)
    assert captured["auth"].user_id == "user-1"


async def test_builder_filters_allowed_tools():
    integration = _integration(
        {
            "url": "https://mcp.example.com/mcp",
            "auth": {"type": "oauth"},
            "allowed_tools": ["search_threads"],
        }
    )
    from pydantic_ai import FunctionToolset

    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        with patch.object(
            builder,
            "has_connection",
            new=AsyncMock(return_value=True),
        ):
            with patch.object(
                builder, "build_mcp_toolset", return_value=FunctionToolset()
            ):
                toolsets = await builder.build_knowledge_base_toolsets(
                    object(), "org-1", None, "user-1"
                )

    # The filter is applied before prefixing/recording.
    from pydantic_ai import PrefixedToolset

    assert isinstance(toolsets[0].wrapped, PrefixedToolset)
    assert toolsets[0].wrapped.wrapped.__class__.__name__ == "FilteredToolset"


async def test_builder_static_mcp_does_not_require_user():
    integration = _integration({"url": "https://mcp.example.com/mcp"}, name="Static")
    from pydantic_ai import FunctionToolset

    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        with patch.object(
            builder, "build_mcp_toolset", return_value=FunctionToolset()
        ) as build:
            toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)

    assert len(toolsets) == 1
    assert build.call_args.kwargs["auth"] is None
