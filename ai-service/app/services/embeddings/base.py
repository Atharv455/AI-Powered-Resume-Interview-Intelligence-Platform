"""Embedding provider abstraction (ADR-008).

Every vector is stored with the model identifier that produced it; vectors from different models must
never be compared.
"""

from dataclasses import dataclass
from typing import Literal, Protocol

EmbeddingKind = Literal["passage", "query"]


@dataclass(frozen=True)
class EmbeddingResult:
    model: str
    dim: int
    vectors: list[list[float]]


class EmbeddingProvider(Protocol):
    name: str
    model: str
    dim: int

    async def embed(self, texts: list[str], kind: EmbeddingKind) -> EmbeddingResult: ...
