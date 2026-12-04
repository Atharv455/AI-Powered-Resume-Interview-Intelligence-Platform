import pytest
from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.core.security import require_internal_token


@pytest.fixture
def protected_client() -> TestClient:
    """A throwaway /internal/v1 route guarded the same way future endpoints will be."""
    get_settings.cache_clear()
    router = APIRouter(prefix="/internal/v1", dependencies=[Depends(require_internal_token)])

    @router.get("/ping")
    def ping() -> dict[str, str]:
        return {"ok": "yes"}

    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def test_missing_token_is_rejected(protected_client: TestClient) -> None:
    assert protected_client.get("/internal/v1/ping").status_code == 401


def test_wrong_token_is_rejected(protected_client: TestClient) -> None:
    response = protected_client.get("/internal/v1/ping", headers={"X-Internal-Token": "wrong-token-value-xx"})
    assert response.status_code == 401


def test_correct_token_is_accepted(protected_client: TestClient) -> None:
    token = "test-internal-token-0123456789"  # set in conftest.py
    response = protected_client.get("/internal/v1/ping", headers={"X-Internal-Token": token})
    assert response.status_code == 200


def test_unimplemented_providers_are_rejected_at_startup() -> None:
    with pytest.raises(ValidationError):
        Settings(internal_token="x" * 32, llm_provider="openai")  # type: ignore[arg-type]
    with pytest.raises(ValidationError):
        Settings(internal_token="x" * 32, embedding_provider="local_onnx")  # type: ignore[arg-type]


def test_short_internal_token_is_rejected() -> None:
    with pytest.raises(ValidationError):
        Settings(internal_token="short")  # type: ignore[arg-type]
