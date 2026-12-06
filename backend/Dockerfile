# Build de las islas React (UI moderna).
FROM node:22-slim AS ui-build

WORKDIR /ui
COPY ui/package.json ui/package-lock.json ./
RUN npm ci
COPY ui/ ./
RUN npm run build


# Runtime Python + frontend clasico + islas compiladas.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Dependencias del backend.
COPY backend/requirements.txt ./requirements.txt
RUN pip install --upgrade pip && pip install -r requirements.txt

# Codigo del backend.
COPY backend/ ./

# Frontend clasico (mapa, diagramas, CSS legado).
COPY frontend/ /frontend/

# Islas React compiladas en la etapa anterior.
COPY --from=ui-build /ui/dist /ui/dist

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
