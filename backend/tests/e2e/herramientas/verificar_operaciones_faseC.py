"""Verificación visual/manual de Operaciones de campo (Fase C).

Uso (desde backend/):
    python tests/e2e/herramientas/verificar_operaciones_faseC.py \
        --url http://127.0.0.1:8022 --username admin --password 12345678 \
        --out ../docs/depuracion/operaciones_faseC
"""
from __future__ import annotations

import argparse
import re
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
    ap.add_argument("--url", default="http://127.0.0.1:8022/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--out", default="docs/depuracion/operaciones_faseC")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    nombre_cuadrilla = f"Cuadrilla {sufijo}"
    titulo = f"Instalación cliente {sufijo}"
    foto = salida / f"evidencia_{sufijo}.png"
    foto.write_bytes(b"\x89PNG\r\n\x1a\n" + b"evidencia de prueba")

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

        pagina.locator("#btn-operaciones").click()
        pagina.wait_for_selector("text=Operaciones de campo", timeout=10000)
        pagina.wait_for_timeout(800)
        pagina.screenshot(path=str(salida / "01_operaciones.png"), full_page=True)

        # Cuadrilla
        pagina.get_by_role("tab", name=re.compile("Cuadrillas")).click()
        pagina.fill('input[placeholder="Nombre de cuadrilla"]', nombre_cuadrilla)
        pagina.fill('input[placeholder="Líder"]', "Líder Prueba")
        pagina.fill('input[placeholder="Teléfono"]', "0414-0000000")
        pagina.get_by_role("button", name="Crear cuadrilla").click()
        pagina.wait_for_selector("text=Cuadrilla creada.", timeout=10000)
        pagina.screenshot(path=str(salida / "02_cuadrillas.png"), full_page=True)

        # Orden
        pagina.get_by_role("button", name="Nueva orden").click()
        pagina.wait_for_selector("text=Nueva orden de trabajo", timeout=10000)
        pagina.fill('input[placeholder="Título de la orden"]', titulo)
        pagina.fill('textarea[placeholder="Descripción"]', "Orden creada por la verificación automática.")
        pagina.fill('textarea[placeholder="Checklist: una tarea por línea"]', "Verificar puerto\nConectar ONT")
        pagina.locator('[role="dialog"]').get_by_text("Sin asignar", exact=True).click()
        pagina.wait_for_timeout(400)
        pagina.get_by_role("option", name=nombre_cuadrilla).click()
        pagina.get_by_role("button", name="Crear orden").click()
        pagina.wait_for_selector("text=Orden creada.", timeout=15000)
        pagina.wait_for_timeout(800)
        pagina.screenshot(path=str(salida / "03_orden_creada.png"), full_page=True)

        # Abrir la orden (volver a la pestaña Órdenes)
        pagina.get_by_role("tab", name=re.compile("Órdenes")).click()
        pagina.wait_for_timeout(500)
        pagina.get_by_role("button", name="Abrir").first.click()
        pagina.wait_for_timeout(800)
        checkboxes = pagina.get_by_role("checkbox")
        for i in range(checkboxes.count()):
            checkboxes.nth(i).click()
            pagina.wait_for_timeout(250)
        pagina.get_by_role("button", name="En curso").click()
        pagina.wait_for_selector("text=Orden OT-", timeout=10000)
        pagina.wait_for_timeout(800)
        pagina.screenshot(path=str(salida / "04_en_curso.png"), full_page=True)

        # Evidencia
        pagina.locator('[role="dialog"] input[type=file]').set_input_files(str(foto))
        pagina.wait_for_selector("text=Evidencia subida.", timeout=15000)
        pagina.wait_for_timeout(800)
        pagina.screenshot(path=str(salida / "05_evidencia.png"), full_page=True)

        # Cerrar
        pagina.get_by_role("button", name="Completada").click()
        pagina.wait_for_timeout(1200)
        pagina.screenshot(path=str(salida / "06_completada.png"), full_page=True)

        # Verificación por API
        res = pagina.evaluate(
            """async (pid) => {
              const r = await fetch(`/api/operaciones/ordenes?proyecto_id=${pid}`);
              return await r.json();
            }""",
            args.proyecto,
        )
        orden = next((o for o in res if o["titulo"] == titulo), None)
        if not orden:
            fallos.append("La orden no aparece en la API")
        else:
            if orden["estado"] != "completada":
                fallos.append(f"Estado esperado completada, es {orden['estado']}")
            if not orden["checklist"] or not all(i["hecho"] for i in orden["checklist"]):
                fallos.append(f"Checklist incompleto: {orden['checklist']}")
            if len(orden["evidencias"]) != 1:
                fallos.append(f"Evidencias esperadas 1, hay {len(orden['evidencias'])}")
            notas.append(f"Orden {orden['codigo']} completada con {len(orden['evidencias'])} evidencia(s)")

            # Limpieza
            pagina.evaluate(
                """async (oid) => { await fetch(`/api/operaciones/ordenes/${oid}`, {method:'DELETE'}); }""",
                orden["id"],
            )
        pagina.evaluate(
            """async (pid) => {
              const r = await fetch(`/api/operaciones/cuadrillas?proyecto_id=${pid}`);
              const cs = await r.json();
              const c = cs.find(x => x.nombre.startsWith('Cuadrilla '));
              if (c) await fetch(`/api/operaciones/cuadrillas/${c.id}`, {method:'DELETE'});
            }""",
            args.proyecto,
        )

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
    print(f"\nOK: operaciones de campo verificadas. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
