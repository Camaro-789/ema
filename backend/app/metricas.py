"""Métricas básicas en memoria (por proceso) para /api/metrics."""
from __future__ import annotations

import threading
import time
from collections import Counter

_inicio = time.time()
_lock = threading.Lock()
_total = 0
_errores = 0
_por_estado: Counter = Counter()
_duracion_ms = 0.0


def registrar(status: int, duracion_ms: float) -> None:
    global _total, _errores, _duracion_ms
    with _lock:
        _total += 1
        _por_estado[int(status)] += 1
        _duracion_ms += float(duracion_ms or 0)
        if int(status) >= 500:
            _errores += 1


def snapshot() -> dict:
    with _lock:
        total = _total
        duracion = _duracion_ms
        estados = dict(_por_estado)
        errores = _errores
    return {
        "uptime_s": round(time.time() - _inicio, 1),
        "requests": total,
        "errors_5xx": errores,
        "avg_ms": round(duracion / total, 2) if total else 0.0,
        "by_status": {str(k): v for k, v in sorted(estados.items())},
    }


def prometheus() -> str:
    datos = snapshot()
    lineas = [
        "# HELP fibermap_uptime_seconds Tiempo desde el arranque.",
        "# TYPE fibermap_uptime_seconds gauge",
        f"fibermap_uptime_seconds {datos['uptime_s']}",
        "# HELP fibermap_requests_total Peticiones atendidas.",
        "# TYPE fibermap_requests_total counter",
        f"fibermap_requests_total {datos['requests']}",
        "# HELP fibermap_errors_5xx_total Respuestas 5xx.",
        "# TYPE fibermap_errors_5xx_total counter",
        f"fibermap_errors_5xx_total {datos['errors_5xx']}",
        "# HELP fibermap_request_duration_ms_sum Suma de duraciones.",
        "# TYPE fibermap_request_duration_ms_sum counter",
        f"fibermap_request_duration_ms_sum {round(datos['avg_ms'] * datos['requests'], 2)}",
    ]
    for estado, cantidad in datos["by_status"].items():
        lineas.append(f'fibermap_responses_total{{status="{estado}"}} {cantidad}')
    return "\n".join(lineas) + "\n"
