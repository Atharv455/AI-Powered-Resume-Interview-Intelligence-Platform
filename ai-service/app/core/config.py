"""Service configuration, read from environment variables only.

Provider fields are `Literal` types listing what actually exists: in Phase 1 only the fake providers are
implemented, so any other value fails at startup instead of silently doing nothing.
"""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore", case_sensitive=False)

    app_env: Literal["local", "free", "aws", "test"] = "local"
    version: str = "0.1.0"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    # Shared secret expected in X-Internal-Token on /internal/v1/* endpoints.
    internal_token: SecretStr = Field(min_length=16)

    llm_provider: Literal["fake"] = "fake"
    embedding_provider: Literal["fake"] = "fake"
    embedding_dim: int = Field(default=384, gt=0, le=4096)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # required values come from the environment
