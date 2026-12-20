"""Prueba de carga ligera contra una API en marcha (Fase 4).

Uso:
    python backend/scripts/benchmark_mapa.py --url http://127.0.0.1:8000 \
        --proyecto 1 --peticiones 40 --concurrencia 4 --limite 500

Solo hace peticiones GET de lectura; no modifica datos. Con AUTH_ENABLED=1
pasa `--token <jwt>` (o `--incluir-admin` solo si el token es admin).
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor


def _peticion(url: str, token: str | None) -> tuple[int, float]:
    cabeceras = {"Accept": "application/json"}
    if token:
        cabeceras["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=cabeceras, method="GET")
    inicio = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            resp.read()
            return resp.status, (time.perf_counter() - inicio) * 1000.0
    except urllib.error.HTTPError as exc:
        exc.read()
        return exc.code, (time.perf_counter() - inicio) * 1000.0
    except Exception:
        return 0, (time.perf_counter() - inicio) * 1000.0


def _percentil(valores: list[float], p: float) -> float:
    if not valores:
        return 0.0
    ordenados = sorted(valores)
    idx = min(len(ordenados) - 1, max(0, int(round((len(ordenados) - 1) * p))))
    return ordenados[idx]


def main() -> int:
    ap = argparse.ArgumentParser(description="Benchmark GET de endpoints del mapa")
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--peticiones", type=int, default=40)
    ap.add_argument("--concurrencia", type=int, default=4)
    ap.add_argument("--limite", type=int, default=500)
    ap.add_argument("--token", default="")
    ap.add_argument("--incluir-admin", action="store_true", help="Incluye /api/auditoria (requiere admin)")
    args = ap.parse_args()

    base = args.url.rstrip("/")
    pid = args.proyecto
    rutas = [
        "/api/health",
        f"/api/elementos/todos?proyecto_id={pid}&limite={args.limite}&offset=0",
        f"/api/clientes?proyecto_id={pid}&limite={args.limite}",
        f"/api/operaciones/ordenes?proyecto_id={pid}&limite={args.limite}&offset=0",
    ]
    if args.incluir_admin:
        rutas.append(f"/api/auditoria?limite={min(args.limite, 500)}&offset=0")

    tareas = [base + rutas[i % len(rutas)] for i in range(max(1, args.peticiones))]
    resultados: list[tuple[int, float]] = []
    inicio = time.perf_counter()
    with ThreadPoolExecutor(max_workers=max(1, args.concurrencia)) as pool:
        for item in pool.map(lambda u: _peticion(u, args.token or None), tareas):
            resultados.append(item)
    duracion = time.perf_counter() - inicio

    latencias = [ms for _, ms in resultados]
    codigos: dict[int, int] = {}
    for code, _ in resultados:
        codigos[code] = codigos.get(code, 0) + 1
    errores = sum(n for code, n in codigos.items() if code < 200 or code >= 400)
    resumen = {
        "peticiones": len(resultados),
        "concurrencia": args.concurrencia,
        "duracion_s": round(duracion, 3),
        "rps": round(len(resultados) / duracion, 2) if duracion > 0 else 0,
        "latencias_ms": {
            "media": round(statistics.fmean(latencias), 2) if latencias else 0,
            "p50": round(_percentil(latencias, 0.50), 2),
            "p95": round(_percentil(latencias, 0.95), 2),
            "p99": round(_percentil(latencias, 0.99), 2),
            "max": round(max(latencias), 2) if latencias else 0,
        },
        "codigos": {str(k): v for k, v in sorted(codigos.items())},
        "errores": errores,
    }
    print(json.dumps(resumen, ensure_ascii=False, indent=2))
    return 0 if errores == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
