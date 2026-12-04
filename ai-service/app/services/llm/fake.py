import copy
from typing import Any

from app.services.llm.base import LLMInvalidOutputError, LLMRequest, LLMResult


class FakeLLMProvider:
    """Deterministic provider for tests, CI and local development. Makes no network calls.

    Responses are registered per task; an unregistered task raises, so a test can never pass by accident
    on an empty response.
    """

    name = "fake"
    model = "fake-model"

    def __init__(self, responses: dict[str, dict[str, Any]] | None = None) -> None:
        self._responses = dict(responses or {})
        self.calls: list[LLMRequest] = []

    def register(self, task: str, response: dict[str, Any]) -> None:
        self._responses[task] = response

    async def complete_json(self, request: LLMRequest) -> LLMResult:
        self.calls.append(request)
        if request.task not in self._responses:
            raise LLMInvalidOutputError(f"No fake response registered for task '{request.task}'")
        return LLMResult(
            data=copy.deepcopy(self._responses[request.task]),
            provider=self.name,
            model=self.model,
            prompt_version=request.prompt_version,
            input_tokens=0,
            output_tokens=0,
        )
