from unittest.mock import AsyncMock, MagicMock, patch

from lee_shared.services.knowledge_base import http_provider


def test_render_prompt_query_only():
    assert http_provider.render_prompt("{query}", "hello", None) == "hello"


def test_render_prompt_with_opportunity_fields():
    rendered = http_provider.render_prompt(
        "Opportunity {opportunity_name}: {query}",
        "pricing",
        {"opportunity_name": "Acme"},
    )
    assert rendered == "Opportunity Acme: pricing"


def test_render_prompt_falls_back_on_unknown_field():
    rendered = http_provider.render_prompt("{missing_field} {query}", "q", {})
    assert "q" in rendered


def test_to_documents_shapes():
    assert http_provider._to_documents("plain")[0].content == "plain"
    docs = http_provider._to_documents([{"title": "T", "content": "C"}])
    assert docs[0].title == "T" and docs[0].content == "C"
    assert http_provider._to_documents(None) == []


async def test_retrieve_parses_response_path():
    payload = {"data": {"items": [{"title": "A", "text": "B"}]}}
    response = MagicMock()
    response.json.return_value = payload
    response.raise_for_status = MagicMock()

    client = AsyncMock()
    client.request.return_value = response
    client.__aenter__.return_value = client
    client.__aexit__.return_value = None

    with patch.object(http_provider.httpx, "AsyncClient", return_value=client):
        docs = await http_provider.retrieve(
            {
                "url": "https://kb.example/query",
                "prompt_template": "Answer {query}",
                "response_path": "data.items",
            },
            "q",
            {},
        )

    assert len(docs) == 1
    assert docs[0].title == "A"
    assert docs[0].content == "B"
    client.request.assert_called_once()
    _, kwargs = client.request.call_args
    assert kwargs["json"]["query"] == "q"
    assert kwargs["json"]["prompt"] == "Answer q"


async def test_retrieve_requires_url():
    try:
        await http_provider.retrieve({}, "q", {})
    except ValueError as e:
        assert "url" in str(e)
    else:  # pragma: no cover
        raise AssertionError("expected ValueError")
