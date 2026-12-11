# syntax=docker/dockerfile:1
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN groupadd --system app && useradd --system --gid app --no-create-home app
WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app/ app/

USER app
EXPOSE 8000
# Python's stdlib is used for the health check, so no curl is needed in the image.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://localhost:{os.environ.get(\"PORT\",\"8000\")}/internal/health', timeout=2)" || exit 1
# Shell form so a host-provided PORT is honoured. --proxy-headers is off: this service is never behind a public proxy.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
