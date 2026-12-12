#!/bin/sh
set -eu

# Migraciones + admin una sola vez, antes de lanzar los workers.
if [ "${RUN_INIT:-1}" = "1" ]; then
  python scripts/init_prod.py
fi

exec gunicorn app.main:app \
  -k uvicorn.workers.UvicornWorker \
  -w "${WEB_CONCURRENCY:-4}" \
  -b 0.0.0.0:8000 \
  --timeout 120 \
  --graceful-timeout 30 \
  --access-logfile - \
  --error-logfile -
