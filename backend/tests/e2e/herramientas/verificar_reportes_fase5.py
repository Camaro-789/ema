"""Verificación visual/manual de la Fase 5 (Reportes y exportación).

Uso:
    cd backend
    python tests/e2e/herramientas/verificar_reportes_fase5.py \
        --url http://127.0.0.1:8014 --username admin --password 12345678
"""
from __future__ import annotations

import argparse
import uuid
from pathlib import Path

from playwright.sync_api import sync_playwright


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8014/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--out", default="docs/fase5")
    args = parser.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    errores: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("console", lambda msg: errores.append(f"console: {msg.text}")
                  if msg.type == "error" else None)

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.wait_for_timeout(4000)

        errores.clear()

        # Un cliente para que los reportes tengan datos de cobertura.
        pagina.locator('div[title="Clientes"]').click()
        pagina.wait_for_selector("text=Clientes / Abonados", timeout=10000)
        pagina.get_by_text("Nuevo cliente", exact=True).first.click()
        pagina.fill('input[placeholder="Nombre completo o razón social"]', f"Cliente Reporte {sufijo}")
        pagina.fill('input[placeholder="Calle, número, sector"]', "Calle Reporte, Sector Centro")
        pagina.fill('input[placeholder="7.766"]', "7.766")
        pagina.fill('input[placeholder="-72.225"]', "-72.225")
        pagina.get_by_role("button", name="Guardar cliente").click()
        pagina.wait_for_selector("text=Cliente guardado.", timeout=15000)
        pagina.get_by_role("button", name="Cerrar").last.click()
        pagina.wait_for_timeout(500)

        # Reportes
        pagina.locator('div[title="Reportes"]').click()
        pagina.wait_for_selector("text=Reportes de Red", timeout=15000)
        pagina.wait_for_timeout(1200)
        pagina.screenshot(path=str(salida / "resumen.png"), full_page=True)

        for tab, archivo in [
            ("Ocupación", "ocupacion.png"),
            ("Capacidad", "capacidad.png"),
            ("Cobertura", "cobertura.png"),
            ("Salud de red", "salud.png"),
        ]:
            pagina.get_by_role("tab", name=tab).click()
            pagina.wait_for_timeout(700)
            pagina.screenshot(path=str(salida / archivo), full_page=True)

        # Exportación CSV
        try:
            with pagina.expect_download(timeout=15000) as info:
                pagina.get_by_role("button", name="Red CSV").click()
            descarga = info.value
            print("Descarga:", descarga.suggested_filename)
        except Exception as exc:
            errores.append(f"No se pudo descargar el CSV: {exc}")

        print("Cliente:", f"Cliente Reporte {sufijo}")
        navegador.close()

    if errores:
        print("ERRORES:")
        for e in errores:
            print(" -", e)
        return 1
    print(f"OK: reportes y exportación verificados. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
