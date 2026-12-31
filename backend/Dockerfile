# Build del cliente web unificado (React 19 + TypeScript + Vite).
FROM node:24-slim AS frontend-build

WORKDIR /workspace/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build


# Runtime Python + shell HTML + recursos estáticos + bundle compilado.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Dependencias del backend (incluye gunicorn y redis).
COPY backend/requirements.txt ./requirements.txt
RUN pip install --upgrade pip && pip install -r requirements.txt

# Codigo del backend + entrypoint.
COPY backend/ ./
RUN chmod +x /app/docker-entrypoint.sh

# Cliente web estático y bundle compilado (sin exponer fuentes TS ni node_modules).
COPY frontend/index.html /frontend/index.html
COPY frontend/public/ /frontend/public/
COPY --from=frontend-build /workspace/frontend/dist /frontend/dist

EXPOSE 8000

CMD ["/app/docker-entrypoint.sh"]
