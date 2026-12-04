from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Stable contract: the core API's readiness check depends on `status`."""

    status: Literal["UP"]
    service: Literal["ai-service"]
    version: str
