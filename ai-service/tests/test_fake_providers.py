import math

import pytest

from app.core.config import Settings
from app.services.embeddings.factory import create_embedding_provider
from app.services.embeddings.fake import FakeEmbeddingProvider
from app.services.llm.base import LLMInvalidOutputError, LLMRequest
from app.services.llm.factory import create_llm_provider
from app.services.llm.fake import FakeLLMProvider

pytestmark = pytest.mark.anyio


def _request(task: str) -> LLMRequest:
    return LLMRequest(task=task, system="sys", user="<doc>x</doc>", json_schema={}, prompt_version="v1")


async def test_fake_llm_returns_registered_response_without_network() -> None:
    provider = FakeLLMProvider({"extract_resume": {"skills": ["Java"]}})

    result = await provider.complete_json(_request("extract_resume"))

    assert result.data == {"skills": ["Java"]}
    assert result.provider == "fake"
    assert result.prompt_version == "v1"
    assert len(provider.calls) == 1


async def test_fake_llm_response_is_isolated_from_caller_mutation() -> None:
    provider = FakeLLMProvider({"t": {"items": [1]}})
    first = await provider.complete_json(_request("t"))
    first.data["items"].append(2)

    second = await provider.complete_json(_request("t"))
    assert second.data == {"items": [1]}


async def test_fake_llm_fails_loudly_for_unregistered_task() -> None:
    with pytest.raises(LLMInvalidOutputError):
        await FakeLLMProvider().complete_json(_request("unknown"))


async def test_fake_embeddings_are_deterministic_normalised_and_sized() -> None:
    provider = FakeEmbeddingProvider(dim=384)

    a1 = (await provider.embed(["Spring Boot"], "passage")).vectors[0]
    a2 = (await provider.embed(["Spring Boot"], "passage")).vectors[0]
    b = (await provider.embed(["Docker"], "passage")).vectors[0]

    assert a1 == a2
    assert a1 != b
    assert len(a1) == 384
    assert math.isclose(math.sqrt(sum(v * v for v in a1)), 1.0, rel_tol=1e-9)


def test_factories_build_fake_providers_from_settings() -> None:
    settings = Settings(internal_token="x" * 32, embedding_dim=128)  # type: ignore[arg-type]

    assert create_llm_provider(settings).name == "fake"
    embeddings = create_embedding_provider(settings)
    assert embeddings.name == "fake"
    assert embeddings.dim == 128
