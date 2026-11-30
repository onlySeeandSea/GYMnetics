# GYMnetics API for a container host (Render's free web service uses this; see docs/DEPLOYMENT.md).
# Secrets (database URL, JWT secret, AI keys) come from the host's environment settings, never from this image.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY alembic.ini .
COPY alembic ./alembic
COPY app ./app
COPY data ./data

RUN useradd --create-home --uid 10001 gymnetics
USER gymnetics

# Hosts set PORT. Migrations run on every start (free plans have no separate pre-deploy step); they are a no-op
# when the database is already up to date.
ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
