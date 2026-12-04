import hashlib
import math
import struct

from app.services.embeddings.base import EmbeddingKind, EmbeddingResult


class FakeEmbeddingProvider:
    """Deterministic, L2-normalised pseudo-embeddings derived from SHA-256. No model download.

    Identical text gives identical vectors; different text gives (almost certainly) different vectors.
    The vectors carry no semantic meaning, so they are only suitable for tests and wiring.
    """

    name = "fake"

    def __init__(self, dim: int = 384) -> None:
        self.dim = dim
        self.model = f"fake-sha256-{dim}"

    async def embed(self, texts: list[str], kind: EmbeddingKind) -> EmbeddingResult:
        return EmbeddingResult(model=self.model, dim=self.dim, vectors=[self._vector(t, kind) for t in texts])

    def _vector(self, text: str, kind: EmbeddingKind) -> list[float]:
        values: list[float] = []
        counter = 0
        while len(values) < self.dim:
            digest = hashlib.sha256(f"{kind}:{counter}:{text}".encode()).digest()
            # 8 unsigned 32-bit ints per digest, mapped to [-1, 1]
            values.extend(v / 2**31 - 1.0 for v in struct.unpack(">8I", digest))
            counter += 1
        values = values[: self.dim]
        norm = math.sqrt(sum(v * v for v in values)) or 1.0
        return [v / norm for v in values]
