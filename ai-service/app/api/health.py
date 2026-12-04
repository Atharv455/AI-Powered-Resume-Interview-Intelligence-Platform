from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.models.health import HealthResponse

router = APIRouter(tags=["health"])


# Unauthenticated on purpose: it reveals only liveness and is used by container health checks.
# Every data-bearing endpoint lives under /internal/v1 and requires X-Internal-Token.
@router.get("/internal/health", response_model=HealthResponse)
def health(settings: Annotated[Settings, Depends(get_settings)]) -> HealthResponse:
    return HealthResponse(status="UP", service="ai-service", version=settings.version)
