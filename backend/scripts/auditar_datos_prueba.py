"""Audita datos/scripts de prueba antes de limpiar (solo lectura).

Uso:
    python scripts/auditar_datos_prueba.py [--json]

No borra nada: lista candidatos con nombre TEST/E2E/PRUEBA/DEMO/DEBUG en
usuarios, tipos y elementos, y archivos de BD sintéticos en `data/`.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))

from sqlalchemy import text  # noqa: E402

from app.database import SessionLocal  # noqa: E402

PATRONES = ("%TEST%", "%E2E%", "%PRUEBA%", "%DEMO%", "%DEBUG%")
CONSULTAS = (
    ("usuarios", "SELECT COUNT(*) FROM usuarios WHERE UPPER(username) LIKE :p"),
    ("tipos", "SELECT COUNT(*) FROM ftth_tipos WHERE UPPER(nombre_id) LIKE :p"),
    ("elementos", "SELECT COUNT(*) FROM ftth_elementos "
                  "WHERE UPPER(CAST(propiedades_instancia AS TEXT)) LIKE :p"),
)


def auditar() -> dict:
    resultado = {}
    with SessionLocal() as db:
        for nombre, sql in CONSULTAS:
            try:
                total = 0
                for patron in PATRONES:
                    total += int(db.execute(text(sql), {"p": patron}).scalar() or 0)
                resultado[nombre] = total
            except Exception as error:  # tabla ausente en alguna instalación
                resultado[nombre] = f"no disponible ({error})"

    datos = RAIZ.parent / "data"
    sinteticas = []
    if datos.exists():
        for archivo in sorted(datos.glob("*.db")):
            bajo = archivo.name.lower()
            if any(marca in bajo for marca in ("_test", "_debug", "_tmp", "pytest")):
                sinteticas.append(archivo.name)
    resultado["bd_sinteticas"] = sinteticas
    return resultado


def main() -> int:
    ap = argparse.ArgumentParser(description="Auditoría de datos de prueba (solo lectura).")
    ap.add_argument("--json", action="store_true", help="Salida JSON.")
    args = ap.parse_args()

    datos = auditar()
    if args.json:
        print(json.dumps(datos, ensure_ascii=False, indent=2))
        return 0

    print("Candidatos de prueba (revisar antes de borrar):")
    print(f"  usuarios:  {datos['usuarios']}")
    print(f"  tipos:     {datos['tipos']}")
    print(f"  elementos: {datos['elementos']}")
    print("  BD sintéticas en data/:")
    for nombre in datos["bd_sinteticas"] or ["  (ninguna)"]:
        print(f"    - {nombre}")
    print("\nEste script NO borra nada. Borra desde la UI o con respaldo previo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
