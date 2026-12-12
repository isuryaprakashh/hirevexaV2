# Hirevexa backend image.
#   docker build -t hirevexa-backend ./backend
#   docker run --rm -p 5001:5001 -v hirevexa-data:/data --env-file backend/.env hirevexa-backend
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencies first, so this layer is cached until requirements change.
# Build with --build-arg INSTALL_GEMINI=true to include the optional Gemini SDK.
ARG INSTALL_GEMINI=false
COPY requirements.txt .
RUN pip install -r requirements.txt \
    && if [ "$INSTALL_GEMINI" = "true" ]; then pip install "google-genai~=3.9"; fi

# Run as an unprivileged user. /data holds the SQLite database; it is created
# and owned here so a fresh named volume mounted there is writable.
RUN useradd --create-home --uid 10001 hirevexa \
    && mkdir /data && chown hirevexa:hirevexa /data
COPY --chown=hirevexa:hirevexa . .
USER hirevexa

# Persist the database outside the container. Override DATABASE_URL to use
# another database server instead.
ENV DATA_DIR=/data \
    DATABASE_URL=sqlite:////data/hirevexa.db
VOLUME ["/data"]

EXPOSE 5001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5001/api/health', timeout=4)"]

# ONE worker process on purpose. Several things live in process memory: the
# background worker pool that analyses resumes, the job-feed cache (several
# workers would each poll the providers), the rate-limit counters, and the
# embedding / vector-index caches. Threads provide the concurrency (requests
# mostly wait on the LLM), and SQLite in WAL mode is safe across them.
# The timeout is above LLM_TIMEOUT_SECONDS so slow model replies are not killed.
CMD ["gunicorn", "app:app", "--bind", "0.0.0.0:5001", "--workers", "1", "--threads", "8", "--timeout", "180", "--access-logfile", "-"]
