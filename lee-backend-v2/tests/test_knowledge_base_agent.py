from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from lee_backend_v2.services.agent import (
    AgentDeps,
    _resolve_knowledge_base_toolsets,
    handle_user_query,
)
from lee_backend_v2.services.agent.capabilities.knowledge_base import (
    KnowledgeBaseCapability,
)
import lee_backend_v2.services.agent as agent_module


def _deps(**kwargs):
    base = dict(
        session=SimpleNamespace(),
        settings=SimpleNamespace(),
        user_id="user-1",
        org_id="org-1",
        opportunity_id="opp-1",
    )
    base.update(kwargs)
    return AgentDeps(**base)


async def test_resolve_toolsets_fails_open():
    deps = _deps()
    with patch(
        "lee_backend_v2.services.knowledge_base.build_knowledge_base_toolsets",
        new=AsyncMock(side_effect=RuntimeError("boom")),
    ):
        toolsets = await _resolve_knowledge_base_toolsets(deps)
    assert toolsets == []


async def test_resolve_toolsets_without_org_returns_empty():
    deps = _deps(org_id=None)

    async def _execute(*args, **kwargs):
        return SimpleNamespace(scalar_one_or_none=lambda: None)

    deps.session = SimpleNamespace(execute=_execute)
    toolsets = await _resolve_knowledge_base_toolsets(deps)
    assert toolsets == []


async def test_handle_user_query_attaches_knowledge_base_toolsets():
    deps = _deps()
    sentinel = [object()]
    fake_result = SimpleNamespace(output="ok")

    with patch.object(agent_module, "get_model", return_value=object()):
        with patch.object(agent_module.agent, "run", new=AsyncMock(return_value=fake_result)) as run_mock:
            with patch(
                "lee_backend_v2.services.knowledge_base.build_knowledge_base_toolsets",
                new=AsyncMock(return_value=sentinel),
            ):
                result = await handle_user_query("hello", deps)

    assert result.output == "ok"
    assert deps.has_knowledge_base is True
    _, kwargs = run_mock.call_args
    assert kwargs["toolsets"] == sentinel


def test_capability_is_gated_by_deps_flag():
    assert KnowledgeBaseCapability.is_used(SimpleNamespace(has_knowledge_base=True)) is True
    assert KnowledgeBaseCapability.is_used(SimpleNamespace(has_knowledge_base=False)) is False
