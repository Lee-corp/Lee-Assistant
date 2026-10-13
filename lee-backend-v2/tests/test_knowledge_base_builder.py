from types import SimpleNamespace
from unittest.mock import patch

from pydantic_ai import FunctionToolset, PrefixedToolset

from lee_backend_v2.services.knowledge_base import builder
from lee_backend_v2.services.knowledge_base.recording import RecordingToolset


def _integration(name, provider_type, config=None, integration_id="cfg-0001"):
    return SimpleNamespace(
        id=integration_id, name=name, provider_type=provider_type, config=config or {}
    )


async def test_build_returns_empty_without_configs():
    with patch.object(builder, "get_knowledge_base_configs", return_value=[]):
        toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)
    assert toolsets == []


async def test_build_http_prompt_toolset():
    integration = _integration(
        "Internal Wiki",
        "http_prompt",
        {"url": "https://kb.example/q", "prompt_template": "{query}"},
    )
    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)

    assert len(toolsets) == 1
    assert isinstance(toolsets[0], FunctionToolset)


async def test_build_mcp_toolset_is_wrapped_and_prefixed():
    integration = _integration("Merlin", "mcp", {"url": "https://mcp.example/mcp"})
    dummy_mcp = FunctionToolset()

    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        with patch.object(builder, "build_mcp_toolset", return_value=dummy_mcp):
            toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)

    assert len(toolsets) == 1
    recording_toolset = toolsets[0]
    assert isinstance(recording_toolset, RecordingToolset)
    assert isinstance(recording_toolset.wrapped, PrefixedToolset)
    assert recording_toolset.wrapped.prefix.startswith("kb_merlin_")


async def test_build_uses_unique_prefixes_for_duplicate_names():
    first = _integration(
        "My KB", "mcp", {"url": "https://a.example/mcp"}, integration_id="11111111-aaaa"
    )
    second = _integration(
        "My KB", "mcp", {"url": "https://b.example/mcp"}, integration_id="22222222-bbbb"
    )
    dummy_mcp = FunctionToolset()

    with patch.object(builder, "get_knowledge_base_configs", return_value=[first, second]):
        with patch.object(builder, "build_mcp_toolset", return_value=dummy_mcp):
            toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)

    prefixes = {toolset.wrapped.prefix for toolset in toolsets}
    assert len(prefixes) == 2


async def test_build_skips_unknown_provider_type():
    integration = _integration("Weird", "carrier_pigeon", {})
    with patch.object(builder, "get_knowledge_base_configs", return_value=[integration]):
        toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)
    assert toolsets == []


async def test_build_survives_a_broken_integration():
    good = _integration("Good", "http_prompt", {"url": "https://kb.example/q"})
    bad = _integration("Bad", "mcp", {})  # missing url -> build_mcp_toolset raises

    with patch.object(builder, "get_knowledge_base_configs", return_value=[bad, good]):
        with patch.object(builder, "build_mcp_toolset", side_effect=ValueError("no url")):
            toolsets = await builder.build_knowledge_base_toolsets(object(), "org-1", None)

    assert len(toolsets) == 1
    assert isinstance(toolsets[0], FunctionToolset)
