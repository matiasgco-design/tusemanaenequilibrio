FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    AGENDA_DB_PATH=/data/agenda.sqlite3 \
    AGENDA_SEED_DEMO=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && groupadd --gid 10001 agenda \
    && useradd --uid 10001 --gid agenda --no-create-home agenda \
    && mkdir /data \
    && chown agenda:agenda /data

COPY --chown=agenda:agenda app ./app
USER agenda
VOLUME ["/data"]
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
