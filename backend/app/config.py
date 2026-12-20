"""Interruptores del proyecto de integracion del diagrama POP (Fase 1.4).

`POP_V25_ENABLED`
  Encendido (por defecto) → Map OLT muestra el acceso al diagrama tal como hoy.
  Apagado (`POP_V25_ENABLED=0`) → se oculta TODO acceso al diagrama (menú
  contextual, botón "Abrir Diagrama" y doble clic). El resto del mapa (postes,
  capas, catálogo de tipos, fusiones, cajas) no cambia.

Nota (R8): los endpoints de lectura (`/api/elementos/{id}/nodo`) siguen
respondiendo con la bandera apagada, porque el puente congelado los usa hasta
la Fase 5. La bandera controla el acceso desde la interfaz, no el dato.
"""
import os

_VERDADEROS = {"1", "true", "yes", "si", "sí", "on", "enabled"}
_FALSOS = {"0", "false", "no", "off", "disabled"}


def bandera(nombre: str, por_defecto: bool = True) -> bool:
    """Lee una variable de entorno booleana (sin dependencias externas)."""
    valor = (os.getenv(nombre) or "").strip().lower()
    if not valor:
        return por_defecto
    if valor in _VERDADEROS:
        return True
    if valor in _FALSOS:
        return False
    return por_defecto


def lista(nombre: str, por_defecto: list[str]) -> list[str]:
    """Lee una lista separada por comas (CORS, aliases, etc.)."""
    valor = (os.getenv(nombre) or "").strip()
    if not valor:
        return por_defecto
    return [item.strip() for item in valor.split(",") if item.strip()]


# Origenes permitidos para el navegador.
# - "*" (por defecto) vale para desarrollo local, pero se fuerza
#   `allow_credentials=False` en main.py porque el navegador no admite
#   comodin + credenciales.
# - En produccion: CORS_ORIGINS=https://app.midominio.com,https://admin.midominio.com
CORS_ORIGINS = lista("CORS_ORIGINS", ["*"])


# --- Identidad (Fase 1) -------------------------------------------------------
# AUTH_ENABLED=1 exige login para las rutas de negocio. En tests se desactiva.
AUTH_ENABLED = bandera("AUTH_ENABLED", True)
# Secreto HMAC para firmar los tokens. En produccion es OBLIGATORIO definirlo.
AUTH_SECRET = (os.getenv("AUTH_SECRET") or "dev-secret-change-me").strip()
# Vigencia del token en minutos (12 h por defecto).
AUTH_TOKEN_TTL_MIN = int((os.getenv("AUTH_TOKEN_TTL_MIN") or "720").strip() or "720")
# Auditoria de peticiones de escritura.
AUDITORIA_ENABLED = bandera("AUDITORIA_ENABLED", True)

# --- Despliegue ---------------------------------------------------------------
# development | production. En produccion se cachean estaticos y se espera HTTPS.
ENTORNO = (os.getenv("ENTORNO") or "development").strip().lower()
ES_PRODUCCION = ENTORNO in ("production", "prod", "produccion", "producción")

# En produccion el entrypoint corre las migraciones UNA vez antes de los workers.
MIGRAR_AL_ARRANCAR = bandera("MIGRAR_AL_ARRANCAR", True)
ASEGURAR_ADMIN_AL_ARRANCAR = bandera("ASEGURAR_ADMIN_AL_ARRANCAR", True)
# El programador de reportes debe correr en un solo proceso (worker dedicado).
REPORTES_SCHEDULER_ENABLED = bandera("REPORTES_SCHEDULER_ENABLED", True)

# Carpeta persistente para evidencias fotograficas (volumen en produccion).
EVIDENCIAS_DIR = (os.getenv("EVIDENCIAS_DIR") or "").strip()


POP_V25_ENABLED = bandera("POP_V25_ENABLED", True)

# Fase 5.1: el armario abre el MÓDULO NATIVO. Apagado vuelve al puente congelado
# (que sigue en el código, sin borrar, hasta que la paridad esté completa).
POP_NATIVO_EN_ARMARIO = bandera("POP_NATIVO_EN_ARMARIO", True)

# Version del contrato de lectura del diagrama (GET /api/contenedores/{id}/diagrama).
VERSION_CONTRATO_DIAGRAMA = 1

# URL del servidor de teselas vectoriales (Martin/pg_tileserv). Vacío = sin tiles.
TILES_URL = (os.getenv("TILES_URL") or "").strip()
# Activa el modo teselas vectoriales solo si hay URL configurada.
TILES_ENABLED = bool(TILES_URL) and bandera("TILES_ENABLED", True)
# Clustering nativo de puntos en el mapa (opt-in; por defecto el mapa usa GeoJSON).
CLUSTERING_ENABLED = bandera("CLUSTERING_ENABLED", False)
