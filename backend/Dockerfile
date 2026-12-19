FROM python:3.11-slim AS builder

# Create non-root user
RUN groupadd -g 1001 voyago && useradd -u 1001 -g voyago -s /bin/sh voyago

WORKDIR /app

# Install deps in separate layer for caching
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM python:3.11-slim

RUN groupadd -g 1001 voyago && useradd -u 1001 -g voyago -s /bin/sh voyago

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

COPY --chown=voyago:voyago . .

# Remove dev/test files
RUN find . -name "*.pyc" -delete && \
    rm -rf tests/ scripts/seed_dev.py __pycache__ .pytest_cache

USER voyago

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--no-access-log"]
