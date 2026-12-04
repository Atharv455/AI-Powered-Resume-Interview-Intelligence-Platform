from app.core.config import Settings
from app.services.llm.base import LLMProvider
from app.services.llm.fake import FakeLLMProvider


def create_llm_provider(settings: Settings) -> LLMProvider:
    # Hosted and Ollama providers are added in Phase 4; Settings rejects their names until then.
    match settings.llm_provider:
        case "fake":
            return FakeLLMProvider()
