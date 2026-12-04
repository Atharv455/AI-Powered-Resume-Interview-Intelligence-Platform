import uuid

from fastapi.testclient import TestClient


def test_health_returns_stable_contract(client: TestClient) -> None:
    response = client.get("/internal/health")

    assert response.status_code == 200
    assert response.json() == {"status": "UP", "service": "ai-service", "version": "0.1.0"}


def test_request_id_is_echoed_when_valid_and_replaced_when_invalid(client: TestClient) -> None:
    valid = str(uuid.uuid4())
    assert client.get("/internal/health", headers={"X-Request-Id": valid}).headers["X-Request-Id"] == valid

    replaced = client.get("/internal/health", headers={"X-Request-Id": "not-a-uuid"}).headers["X-Request-Id"]
    assert uuid.UUID(replaced)


def test_interactive_docs_are_disabled_outside_local(client: TestClient) -> None:
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
