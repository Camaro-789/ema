"""Verificación visual/manual de la importación persistente a la red.

Uso (desde backend/):
    python tests/e2e/herramientas/verificar_importacion_red.py \
        --url http://127.0.0.1:8019 --username admin --password 12345678 \
        --out ../docs/depuracion/importacion_red
"""
from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

from playwright.sync_api import sync_playwright

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8019/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--out", default="docs/depuracion/importacion_red")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    nombre = f"POSTE IMPORT {sufijo}"
    lat, lon = 9.5 + (int(sufijo[:2], 16) % 10) / 100.0, -69.5
    kml = Path(salida / f"import_{sufijo}.kml")
    kml.write_text(
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>'
        f"<name>{nombre}</name><Point><coordinates>{lon},{lat},0</coordinates></Point>"
        "</Placemark></Document></kml>",
        encoding="utf-8",
    )

    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on(
            "console",
            lambda msg: errores.append(f"console: {msg.text}")
            if msg.type == "error" and "failed to load resource" not in msg.text.lower()
            else None,
        )
        pagina.on("dialog", lambda d: d.accept())

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.wait_for_timeout(4000)
        errores.clear()

        def contar() -> int:
            return pagina.evaluate(
                """async (pid) => {
                  const r = await fetch(`/api/elementos/todos?proyecto_id=${pid}&_t=${Date.now()}`, {cache:'no-store'});
                  const d = await r.json();
                  return (d.features || []).length;
                }""",
                args.proyecto,
            )

        antes = contar()
        pagina.locator("#btn-import-red").click()
        pagina.wait_for_selector("text=Importar a la red", timeout=10000)
        pagina.wait_for_timeout(600)
        pagina.screenshot(path=str(salida / "01_modal.png"), full_page=True)

        pagina.set_input_files("#shadcn-islands-root input[type=file]", str(kml))
        pagina.wait_for_selector("text=Vista previa", timeout=20000)
        pagina.wait_for_timeout(800)
        pagina.screenshot(path=str(salida / "02_preview.png"), full_page=True)

        pagina.get_by_role("button", name="Guardar en la red").click()
        pagina.wait_for_selector("text=Importación terminada", timeout=20000)
        pagina.wait_for_timeout(1200)
        pagina.screenshot(path=str(salida / "03_resultado.png"), full_page=True)

        despues = contar()
        if despues != antes + 1:
            fallos.append(f"Se esperaba un elemento nuevo: {antes} → {despues}")

        # Verificar que el nombre viajó al elemento.
        nombres = pagina.evaluate(
            """async (pid) => {
              const r = await fetch(`/api/elementos/todos?proyecto_id=${pid}&_t=${Date.now()}`, {cache:'no-store'});
              const d = await r.json();
              return (d.features || []).map(f => (f.properties.propiedades_instancia || {}).nombre);
            }""",
            args.proyecto,
        )
        if nombre not in nombres:
            fallos.append(f"El nombre '{nombre}' no aparece en los elementos importados")

        notas.append(f"Elementos: {antes} → {despues}")
        notas.append(f"Archivo: {kml.name}")
        if errores:
            fallos.extend(errores)
        navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: importación persistente verificada. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
