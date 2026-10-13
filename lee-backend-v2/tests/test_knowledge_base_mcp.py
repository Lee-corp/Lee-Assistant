from types import SimpleNamespace
from unittest.mock import patch

import pytest

from lee_shared.services.knowledge_base import mcp_toolsets


def test_build_client_requires_url():
    with pytest.raises(ValueError):
        mcp_toolsets._build_client({})


def test_build_mcp_toolset_uses_mcp_toolset():
    fake_client = object()
    with patch.object(mcp_toolsets, "_build_client", return_value=fake_client):
        with patch("pydantic_ai.mcp.MCPToolset") as mock_toolset:
            mcp_toolsets.build_mcp_toolset({"url": "https://mcp.example/mcp"})

    mock_toolset.assert_called_once_with(fake_client)


async def test_discover_tools_maps_names_and_descriptions():
    class _FakeToolset:
        async def list_tools(self):
            return [
                SimpleNamespace(name="search", description="Search docs"),
                SimpleNamespace(name="read", description=None),
            ]

    tools = await mcp_toolsets.discover_tools(_FakeToolset())
    assert [t.name for t in tools] == ["search", "read"]
    assert tools[0].description == "Search docs"
    assert tools[1].description is None
