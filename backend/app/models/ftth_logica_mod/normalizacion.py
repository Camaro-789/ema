"""Constantes TIA-598, splitters y normalización de cables."""
from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    ForeignKey,
    UniqueConstraint,
    Index,
    JSON,
    Text,
    DateTime,
    cast,
)
from sqlalchemy import func
from sqlalchemy import update
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
import math
import re

from app.database import Base


# Código de colores TIA-598-C (12 colores, se cicla para tubos > 12)
TIA598_NOMBRES = [
    "Azul", "Naranja", "Verde", "Marrón", "Pizarra", "Blanco",
    "Rojo", "Negro", "Amarillo", "Violeta", "Rosa", "Aguamarina",
]
TIA598_HEX = [
    "#1E90FF", "#FF8C00", "#22C55E", "#8B4513", "#708090", "#F1F5F9",
    "#EF4444", "#111111", "#EAB308", "#A855F7", "#EC4899", "#06B6D4",
]

# Estados válidos de un hilo
ESTADOS_FIBRA = ("libre", "empalmado", "conectado", "reservado", "averiado")

# Tope del catálogo de splitters: 1x64 es el mayor que se admite. Vive aquí, junto
# al dominio, para que el catálogo de tipos y la materialización usen el MISMO
# número. El frontend lo refleja en frontend/js/ftth-tipos.js (SPLITTER_MAX_*).
MAX_SPLITTER_SALIDAS = 64
MAX_SPLITTER_ENTRADAS = 2

# ── Estructura de la plantilla de un cable (con buffer / drop) ────────────────
# Un cable se define por su ESTRUCTURA:
#   con_buffer → trae buffers (looses). fibras por buffer = total / looses.
#   drop       → cable plano, SIN buffer. Solo total de hilos (1, 2, 4, 6 u 8).
# Estas reglas viven aquí, junto al dominio, para que el catálogo de tipos y la
# materialización usen los MISMOS números. El frontend las refleja en
# frontend/js/ftth-cable-reglas.js (una prueba compara las dos tablas).
ESTRUCTURA_CON_BUFFER = "con_buffer"
ESTRUCTURA_DROP = "drop"
ESTRUCTURAS_CABLE = (ESTRUCTURA_CON_BUFFER, ESTRUCTURA_DROP)

# Plantilla visual que le toca a cada estructura (valor que se guarda en
# ftth_tipos.propiedades.plantilla_visual y que resuelve FTTHPlantillas).
PLANTILLA_VISUAL_CABLE = {
    ESTRUCTURA_CON_BUFFER: "fibra_cable",       # dibuja la franja del buffer
    ESTRUCTURA_DROP: "fibra_cable_drop",        # plano: hilos directos del jacket
}

# Máximo de fibras por buffer que admite cada perfil de fibra.
MAX_FIBRAS_POR_BUFFER_POR_PERFIL = {
    "eia598a": 12,   # EIA/TIA-598-A: buffer de 12 hilos con código de colores
    "abnt": 24,      # ABNT NBR: buffer de hasta 24 hilos
    "custom": 24,    # perfil personalizado: se admite hasta 24
}
# Perfil que se usa cuando la plantilla no declara ninguno.
PERFIL_FIBRA_POR_DEFECTO = "eia598a"

MAX_LOOSES_CABLE = 96            # buffers máximos de un cable
LOOSES_DROP = 1                  # un drop no agrupa: se guarda 1 y no se muestra
HILOS_DROP = (1, 2, 4, 6, 8)     # totales de hilos reales de mercado para un drop


def max_fibras_por_buffer(perfil) -> int:
    """Máximo de fibras por buffer del perfil indicado (por defecto, el más amplio)."""
    clave = str(perfil or "").strip().lower()
    if clave in MAX_FIBRAS_POR_BUFFER_POR_PERFIL:
        return MAX_FIBRAS_POR_BUFFER_POR_PERFIL[clave]
    return MAX_FIBRAS_POR_BUFFER_POR_PERFIL["custom"]


def normalizar_cable(props: dict) -> dict:
    """
    Traduce la plantilla de un cable a sus valores canónicos.

    CON BUFFER  → looses y fibras son la entrada; fibrasLoose = fibras / looses
                  (división EXACTA, sin residuo) y no puede superar el máximo de
                  fibras por buffer del perfil de fibra.
    DROP        → looses = 1 (no se muestra), fibrasLoose = fibras y el total
                  debe ser uno de los valores reales de mercado (1, 2, 4, 6, 8).

    Devuelve una copia de `props` ya normalizada (con `looses`, `fibras`,
    `fibrasLoose` y `plantilla_visual`, y sin `perfil` en un drop).
    Lanza ValueError con el motivo exacto: el catálogo lo convierte en HTTP 400.
    """
    datos = dict(props or {})
    for clave, extremo in (("reserva_A_m", "A"), ("reserva_B_m", "B")):
        if clave not in datos:
            continue
        valor = datos.get(clave)
        if valor in (None, ""):
            datos[clave] = 0.0
            continue
        try:
            numero = float(valor)
        except (TypeError, ValueError):
            raise ValueError(f"La reserva del extremo {extremo} debe ser un número en metros.")
        if numero < 0:
            raise ValueError(f"La reserva del extremo {extremo} no puede ser negativa.")
        datos[clave] = round(numero, 2)

    estructura = str(datos.get("estructura") or ESTRUCTURA_CON_BUFFER).strip().lower()
    if estructura not in ESTRUCTURAS_CABLE:
        raise ValueError(
            f"Estructura de cable «{datos.get('estructura')}» no válida. "
            f"Permitidas: {', '.join(ESTRUCTURAS_CABLE)}."
        )

    if estructura == ESTRUCTURA_DROP:
        total = _entero_cable(datos.get("fibras"))
        if total is None:
            raise ValueError(
                "Un cable drop necesita su número total de hilos (1, 2, 4, 6 u 8)."
            )
        if total not in HILOS_DROP:
            raise ValueError(
                f"Un cable drop solo admite {', '.join(str(n) for n in HILOS_DROP)} hilos "
                f"(se pidieron {total}): no existen cables drop de ese tamaño."
            )
        datos["estructura"] = ESTRUCTURA_DROP
        datos["looses"] = LOOSES_DROP          # fijo internamente, no se muestra
        datos["fibras"] = total
        datos["fibrasLoose"] = total           # sin agrupación real
        datos.pop("perfil", None)              # un drop no tiene perfil de buffer
        datos["plantilla_visual"] = PLANTILLA_VISUAL_CABLE[ESTRUCTURA_DROP]
        return datos

    looses = _entero_cable(datos.get("looses"))
    total = _entero_cable(datos.get("fibras"))
    if looses is None or looses < 1:
        raise ValueError(
            "Un cable con buffer necesita su número de looses (buffers), mayor que cero."
        )
    if looses > MAX_LOOSES_CABLE:
        raise ValueError(
            f"Un cable no puede tener {looses} looses: el máximo es {MAX_LOOSES_CABLE}."
        )
    if total is None or total < 1:
        raise ValueError("Un cable con buffer necesita su número total de fibras.")
    if total % looses != 0:
        raise ValueError(
            f"{total} fibras no se reparten en {looses} looses (sobra "
            f"{total % looses}): el total debe ser divisible exactamente entre el "
            "número de looses."
        )

    por_buffer = total // looses
    perfil = datos.get("perfil") or PERFIL_FIBRA_POR_DEFECTO
    tope = max_fibras_por_buffer(perfil)
    if por_buffer > tope:
        raise ValueError(
            f"{por_buffer} fibras por buffer superan el máximo de {tope} del perfil "
            f"«{perfil}». Baja las fibras o sube los looses."
        )

    datos["estructura"] = ESTRUCTURA_CON_BUFFER
    datos["looses"] = looses
    datos["fibras"] = total
    datos["fibrasLoose"] = por_buffer
    datos["perfil"] = perfil
    datos["plantilla_visual"] = PLANTILLA_VISUAL_CABLE[ESTRUCTURA_CON_BUFFER]
    return datos


def _entero_cable(valor):
    """Entero positivo desde un valor de formulario, o None si no es un número."""
    if valor is None or valor == "":
        return None
    try:
        return int(float(valor))
    except (TypeError, ValueError):
        return None


# Alias corto: el correlativo visible usa el mismo criterio de entero que el resto
# del archivo (y así `numerar_objetos_sin_numero` se lee igual que el resto).
_to_int = _entero_cable

# División de un splitter: "1x8", "1 x 16", "1X4", "2:16" e incluso
# "1x8 (10.7 dB)" (el formato que guarda el formulario de Tipos de objetos).
# Vive aquí para que el catálogo de tipos y la materialización usen el MISMO
# parser: antes cada módulo tenía el suyo y el de materialización fallaba con
# el sufijo "(10.7 dB)".
DIVISION_RE = re.compile(r"(\d+)\s*[xX:]\s*(\d+)")


def parsear_division(division) -> "tuple | None":
    """
    Devuelve (entradas, salidas) a partir de un texto de división, o None.

        '1x8'           -> (1, 8)
        '1 x 16'        -> (1, 16)
        '1x8 (10.7 dB)' -> (1, 8)
        'sin division'  -> None
    """
    if division is None:
        return None
    if isinstance(division, (list, tuple)) and len(division) == 2:
        try:
            entradas, salidas = int(division[0]), int(division[1])
        except (TypeError, ValueError):
            return None
        return (entradas, salidas) if entradas >= 1 and salidas >= 1 else None
    hallado = DIVISION_RE.search(str(division))
    if not hallado:
        return None
    entradas, salidas = int(hallado.group(1)), int(hallado.group(2))
    if entradas < 1 or salidas < 1:
        return None
    return (entradas, salidas)


def color_tia598(numero: int) -> tuple:
    """Devuelve (nombre, hex) del color TIA-598 para una posición 1..N (cicla cada 12)."""
    try:
        n = int(numero)
    except (TypeError, ValueError):
        n = 1
    if n < 1:
        n = 1
    idx = (n - 1) % 12
    return TIA598_NOMBRES[idx], TIA598_HEX[idx]


