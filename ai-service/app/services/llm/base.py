"""LLM provider abstraction (docs/ARCHITECTURE.md §5.6, ADR-009).

Every provider returns JSON that the caller validates against a schema. Vendor SDKs are confined to
provider modules; nothing else in the service may import them.
"""

from dataclasses import dataclass, field
from typing import Any, Protocol


class LLMError(Exception):
    """Base class for provider failures; mapped to stable error codes at the API boundary."""

    code = "AI_PROVIDER_ERROR"


class LLMTimeoutError(LLMError):
    code = "AI_TIMEOUT"


class LLMInvalidOutputError(LLMError):
    code = "AI_OUTPUT_INVALID"


@dataclass(frozen=True)
class LLMRequest:
    task: str  # e.g. "extract_resume", "generate_questions"
    system: str
    user: str  # untrusted content must already be delimited by the caller
    json_schema: dict[str, Any]
    prompt_version: str
    max_output_tokens: int = 1500
    temperature: float = 0.0


@dataclass(frozen=True)
class LLMResult:
    data: dict[str, Any]
    provider: str
    model: str
    prompt_version: str
    input_tokens: int | None = None
    output_tokens: int | None = None
    meta: dict[str, Any] = field(default_factory=dict)


class LLMProvider(Protocol):
    name: str

    async def complete_json(self, request: LLMRequest) -> LLMResult: ...
