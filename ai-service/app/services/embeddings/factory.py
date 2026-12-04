from app.core.config import Settings
from app.services.embeddings.base import EmbeddingProvider
from app.services.embeddings.fake import FakeEmbeddingProvider


def create_embedding_provider(settings: Settings) -> EmbeddingProvider:
    # The local ONNX provider is added in Phase 10; Settings rejects its name until then.
    match settings.embedding_provider:
        case "fake":
            return FakeEmbeddingProvider(dim=settings.embedding_dim)
