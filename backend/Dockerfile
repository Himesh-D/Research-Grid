FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DATABASE_PATH=/data/sqlite/research_platform.db \
    STORAGE_ROOT=/data/storage

WORKDIR /app

# Install Python dependencies first for better layer caching
COPY requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

# Copy backend source only (never bake .env, DBs, or runtime artifacts)
COPY app ./app

# Create persistent data directories and run as a non-root user
RUN useradd --create-home --shell /bin/bash appuser \
    && mkdir -p /data/sqlite /data/storage \
    && chown -R appuser:appuser /app /data

USER appuser

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
