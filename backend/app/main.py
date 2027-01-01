"""MapOlt C.A. - Main Application"""
import os
import sys
from fastapi import Depends, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
import logging

from app import metricas

from app.middleware_auditoria import AuditoriaMiddleware
from app.middleware_contexto import ContextoMiddleware
from app.config import (
    AUTH_ENABLED,
    CORS_ORIGINS,
    ES_PRODUCCION,
    MIGRAR_AL_ARRANCAR,
    ASEGURAR_ADMIN_AL_ARRANCAR,
    POP_V25_ENABLED,
    POP_NATIVO_EN_ARMARIO,
    REPORTES_SCHEDULER_ENABLED,
    CLUSTERING_ENABLED,
    TILES_ENABLED,
    TILES_URL,
    VERSION_CONTRATO_DIAGRAMA,
)

# Agregar directorio actual al path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

app = FastAPI(
    title="MapOlt C.A.",
    description="Sistema de mapeamiento y gestión de redes ópticas",
    version="1.0.0"
)

# Middleware para evitar cache en desarrollo y que F5 recargue siempre cambios al instante
class NoCacheStaticMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        path = request.url.path
        if path == '/' or path.endswith('.html'):
            response.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate, max-age=0'
            response.headers['Pragma'] = 'no-cache'
            response.headers['Expires'] = '0'
        elif ES_PRODUCCION and path.endswith(
            ('.js', '.css', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.woff', '.woff2')
        ):
            response.headers['Cache-Control'] = 'public, max-age=3600'
        elif not ES_PRODUCCION and path.endswith(('.js', '.css', '.json')):
            response.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate, max-age=0'
        return response

app.add_middleware(NoCacheStaticMiddleware)

# Con "*" no se pueden enviar credenciales (el navegador lo rechaza).
# Si el despliegue define CORS_ORIGINS con dominios concretos, se habilitan.
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials="*" not in CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(AuditoriaMiddleware)
app.add_middleware(ContextoMiddleware)
app.add_middleware(GZipMiddleware, minimum_size=1024)

# Import routers
from app.database import Base, engine, SessionLocal
import app.models.ftth_models as _ftth_models  # noqa: F401 — registra tablas FTTH en Base.metadata
import app.models.ftth_logica as _ftth_logica  # noqa: F401 — registra la capa lógica (tubos/hilos/extremos)
import app.models.auth as _auth_models  # noqa: F401 — registra usuarios/auditoría
import app.models.crm as _crm_models  # noqa: F401 — registra clientes/contratos/ONT
import app.models.reportes as _reportes_models  # noqa: F401 — reportes programados
import app.models.operaciones as _operaciones_models  # noqa: F401 — cuadrillas/órdenes
import app.models.olt as _olt_models  # noqa: F401 - ONUs y alarmas OLT
import app.models.tenant as _tenant_models  # noqa: F401 - empresas (tenants)
import app.models.webhooks as _webhooks_models
import app.models.otdr_eventos as _otdr_eventos  # noqa: F401 - eventos/fallas OTDR
import app.models.costos as _costos_models  # noqa: F401 - catálogo insumos, costos y plantillas
from app import tenant_auto as _tenant_auto  # noqa: F401 - asigna tenant_id en tablas hijas
from app.api import maps, formats
from app.api import ftth_tipos, ftth_elementos, ftth_carpetas
from app.api import ftth_logica, ftth_etiquetas, ftth_colores
from app.api import contenedores, ftth_validacion
from app.api import auth as auth_api
from app.api import auditoria as auditoria_api
from app.api import clientes as clientes_api
from app.api import reportes as reportes_api
from app.api import operaciones as operaciones_api
from app.api import olt as olt_api
from app.api import exports as exports_api
from app.api import tenants as tenants_api
from app.api import api_keys as api_keys_api
from app.api import webhooks as webhooks_api
from app.api import otdr_eventos as otdr_eventos_api
from app.api import costos as costos_api
from app.auth import advertencia_secreto, asegurar_admin, usuario_o_escritura
from app.domain.errores import ErrorDominio

Base.metadata.create_all(bind=engine)


def _migrar_al_arranque() -> None:
    """Aplica las migraciones pendientes (Fase 2.1, sustituto de asegurar_migraciones)."""
    from alembic import command
    from alembic.config import Config

    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.environ.setdefault("DATABASE_URL", engine.url.render_as_string(hide_password=False))
    configuracion = Config(os.path.join(raiz, "alembic.ini"))
    configuracion.set_main_option("script_location", os.path.join(raiz, "migrations"))
    command.upgrade(configuracion, "head")


if MIGRAR_AL_ARRANCAR:
    _migrar_al_arranque()


def _asegurar_admin_al_arranque() -> None:
    """Crea el admin inicial y avisa si el secreto es el de desarrollo."""
    advertencia_secreto()
    db = SessionLocal()
    try:
        asegurar_admin(db)
    finally:
        db.close()


if ASEGURAR_ADMIN_AL_ARRANCAR:
    _asegurar_admin_al_arranque()


# Rutas de negocio protegidas. Auth, health, flags y reglas quedan abiertas.
# El router exige lectura autenticada y, en métodos de escritura, rol con permiso.
_PROTEGIDO = [Depends(usuario_o_escritura)]

app.include_router(auth_api.router)
app.include_router(tenants_api.router)
app.include_router(api_keys_api.router)
app.include_router(webhooks_api.router)
app.include_router(otdr_eventos_api.router, dependencies=_PROTEGIDO)
app.include_router(costos_api.router, dependencies=_PROTEGIDO)
app.include_router(auditoria_api.router, dependencies=_PROTEGIDO)
app.include_router(clientes_api.router, dependencies=_PROTEGIDO)
app.include_router(reportes_api.router, dependencies=_PROTEGIDO)
app.include_router(operaciones_api.router, dependencies=_PROTEGIDO)
app.include_router(olt_api.router, dependencies=_PROTEGIDO)
app.include_router(exports_api.router, dependencies=_PROTEGIDO)
app.include_router(maps.router, prefix="/api/v1/maps", tags=["maps"], dependencies=_PROTEGIDO)
app.include_router(formats.router, prefix="/api/v1/formats", tags=["formats"], dependencies=_PROTEGIDO)
# FTTH — tipos, elementos y carpetas
app.include_router(ftth_tipos.router, dependencies=_PROTEGIDO)
app.include_router(ftth_elementos.router, dependencies=_PROTEGIDO)
app.include_router(ftth_carpetas.router, dependencies=_PROTEGIDO)
# Capa lógica FTTH — contención de hilos (tablas nuevas, no afecta al mapa)
app.include_router(ftth_logica.router, dependencies=_PROTEGIDO)
app.include_router(ftth_etiquetas.router, dependencies=_PROTEGIDO)
app.include_router(ftth_colores.router, dependencies=_PROTEGIDO)
# Módulo nativo de contenedores (Fase 2.6/2.7) — armario/POP en esta entrega
app.include_router(contenedores.router, dependencies=_PROTEGIDO)
app.include_router(ftth_validacion.router, dependencies=_PROTEGIDO)


@app.on_event("startup")
async def _iniciar_programador_reportes() -> None:
    import asyncio

    if not REPORTES_SCHEDULER_ENABLED:
        app.state.reportes_task = None
        print("[reportes] programador desactivado en este proceso", flush=True)
        return
    app.state.reportes_task = asyncio.create_task(reportes_api.bucle_reportes())


@app.on_event("shutdown")
async def _detener_programador_reportes() -> None:
    tarea = getattr(app.state, "reportes_task", None)
    if tarea:
        tarea.cancel()


@app.exception_handler(ErrorDominio)
async def _error_dominio(request, exc: ErrorDominio):
    """Errores de negocio → `{codigo, mensaje_es, detalle}` con su status (2.7)."""
    return JSONResponse(status_code=exc.status, content=exc.a_dict())


logger = logging.getLogger("fibermap")


def _request_id(request) -> str:
    return str(getattr(request.state, "request_id", "") or "")


@app.exception_handler(StarletteHTTPException)
async def _error_http(request: Request, exc: StarletteHTTPException):
    contenido = {"detail": exc.detail}
    rid = _request_id(request)
    if rid:
        contenido["request_id"] = rid
    return JSONResponse(
        status_code=exc.status_code,
        content=contenido,
        headers=getattr(exc, "headers", None),
    )


@app.exception_handler(RequestValidationError)
async def _error_validacion(request: Request, exc: RequestValidationError):
    contenido = {"detail": exc.errors()}
    rid = _request_id(request)
    if rid:
        contenido["request_id"] = rid
    return JSONResponse(status_code=422, content=contenido)


@app.exception_handler(Exception)
async def _error_no_controlado(request: Request, exc: Exception):
    rid = _request_id(request)
    logger.exception("Error no controlado en %s %s rid=%s", request.method, request.url.path, rid)
    contenido = {"detail": "Error interno del servidor."}
    if rid:
        contenido["request_id"] = rid
    return JSONResponse(status_code=500, content=contenido)


@app.get("/api/ready", tags=["config"], summary="Readiness: base de datos disponible")
def readiness():
    from sqlalchemy import text

    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse(status_code=503, content={"status": "not_ready"})
    finally:
        db.close()
    return {"status": "ready"}


@app.get("/api/metrics", tags=["config"], summary="Métricas básicas del proceso")
def metrics(formato: str = "json"):
    if (formato or "").strip().lower() == "prometheus":
        return Response(
            content=metricas.prometheus(),
            media_type="text/plain; version=0.0.4",
        )
    return metricas.snapshot()


@app.get("/api/config/flags", tags=["config"],
         summary="Interruptores de la integración del diagrama POP")
async def config_flags():
    """Banderas que el frontend lee al arrancar (Fase 1.4).

    Con `pop_v25_enabled = false` la interfaz oculta todo acceso al diagrama;
    el resto de Map OLT sigue igual.
    """
    return {
        "pop_v25_enabled": POP_V25_ENABLED,
        "pop_nativo_en_armario": POP_NATIVO_EN_ARMARIO,
        "version_contrato_diagrama": VERSION_CONTRATO_DIAGRAMA,
        "auth_enabled": AUTH_ENABLED,
        "tiles_url": TILES_URL,
        "tiles_enabled": TILES_ENABLED,
        "clustering_enabled": CLUSTERING_ENABLED,
    }


@app.get("/api/config/reglas", tags=["config"],
         summary="Reglas de conexión (mismo JSON que usa el validador del servidor)")
async def config_reglas():
    """El frontend SOLO lee estas reglas para dar pistas visuales (Fase 4).

    La autoridad es el servidor: aquí no se valida nada, se informa.
    """
    from app.domain import reglas as reglas_dominio

    return reglas_dominio.reglas()


# Buscar frontend
def find_frontend_path():
    current_dir = os.path.dirname(os.path.abspath(__file__))
    possible_paths = [
        os.path.join(current_dir, "..", "..", "frontend"),
        os.path.join(current_dir, "..", "frontend"),
        os.path.join(os.getcwd(), "frontend"),
    ]
    for path in possible_paths:
        full_path = os.path.abspath(path)
        if os.path.exists(full_path) and os.path.exists(os.path.join(full_path, "index.html")):
            return full_path
    return None

frontend_path = find_frontend_path()
ui_islands_path = (
    os.path.join(frontend_path, "dist")
    if frontend_path
    else os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))
)
if os.path.exists(ui_islands_path):
    app.mount("/ui-islands", StaticFiles(directory=ui_islands_path), name="ui_islands")

if frontend_path:
    public_path = os.path.join(frontend_path, "public")
    static_root = public_path if os.path.isdir(public_path) else frontend_path
    print(f"Frontend found at: {frontend_path}")
    app.mount("/static", StaticFiles(directory=static_root), name="static")

    @app.get("/api/health")
    async def health():
        return {
            "status": "healthy",
            "system": "MapOlt C.A.",
            "version": "1.0.0",
            "frontend": "found" if frontend_path else "not found"
        }

    @app.get("/", response_class=HTMLResponse)
    async def serve_frontend():
        return FileResponse(os.path.join(frontend_path, "index.html"))

    @app.get("/{full_path:path}", response_class=HTMLResponse)
    async def serve_spa(full_path: str, request: Request):
        if full_path.startswith("api/") or full_path.startswith("docs") or full_path.startswith("openapi.json") or full_path.startswith("redoc"):
            return JSONResponse(
                {"error": "Not found", "request_id": _request_id(request)},
                status_code=404,
            )
        static_base = os.path.abspath(static_root)
        file_path = os.path.abspath(os.path.join(static_base, full_path))
        if (
            os.path.commonpath([static_base, file_path]) == static_base
            and os.path.exists(file_path)
            and os.path.isfile(file_path)
        ):
            return FileResponse(file_path)
        return FileResponse(os.path.join(frontend_path, "index.html"))
else:
    print("WARNING: Frontend not found. API only mode.")

    @app.get("/api/health")
    async def health():
        return {
            "status": "healthy",
            "system": "MapOlt C.A.",
            "version": "1.0.0",
            "frontend": "not found"
        }

    @app.get("/")
    async def api_only():
        return {"message": "MapOlt C.A. - API Only", "status": "running"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True, reload_dirs=["app"])
