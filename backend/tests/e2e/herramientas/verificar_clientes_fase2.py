"""Verificación visual/manual de la Fase 2 (Clientes/CRM).

Uso:
    cd backend
    python tests/e2e/herramientas/verificar_clientes_fase2.py \
        --url http://127.0.0.1:8012 --username admin --password 12345678
"""
from __future__ import annotations

import argparse
import uuid
from pathlib import Path

from playwright.sync_api import sync_playwright


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8012/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--out", default="docs/fase2")
    args = parser.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    errores: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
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
        pagina.locator('div[title="Clientes"]').click()
        pagina.wait_for_selector("text=Clientes / Abonados", timeout=10000)
        pagina.wait_for_timeout(500)
        pagina.screenshot(path=str(salida / "clientes_vacio.png"), full_page=True)

        # Nuevo cliente
        pagina.get_by_text("Nuevo cliente", exact=True).first.click()
        pagina.fill('input[placeholder="Nombre completo o razón social"]', f"Cliente Demo {sufijo}")
        pagina.fill('input[placeholder="V-12345678"]', f"V-{sufijo}")
        pagina.fill('input[placeholder="0414-0000000"]', "0414-1234567")
        pagina.fill('input[placeholder="Calle, número, sector"]', "Calle Demo, Sector Centro")
        pagina.fill('input[placeholder="7.766"]', "7.766")
        pagina.fill('input[placeholder="-72.225"]', "-72.225")
        pagina.get_by_role("button", name="Guardar cliente").click()
        pagina.wait_for_selector("text=Cliente guardado.", timeout=15000)
        pagina.wait_for_timeout(500)
        pagina.screenshot(path=str(salida / "cliente_creado.png"), full_page=True)

        # Contrato
        pagina.get_by_role("tab", name="Contratos (0)").click()
        pagina.fill('input[placeholder="Plan (ej. Fibra 300 Mbps)"]', "Fibra 300 Mbps")
        pagina.fill('input[placeholder="Precio"]', "25")
        pagina.get_by_role("button", name="Guardar", exact=True).first.click()
        pagina.wait_for_selector("text=Contrato guardado.", timeout=15000)
        pagina.wait_for_timeout(500)
        pagina.screenshot(path=str(salida / "cliente_contrato.png"), full_page=True)

        # ONT
        pagina.get_by_role("tab", name="ONT (0)").click()
        pagina.fill('input[placeholder="Serie"]', f"ONT{sufijo}")
        pagina.fill('input[placeholder="Modelo"]', "HG8245H")
        pagina.fill('input[placeholder="MAC"]', f"AA:BB:CC:{sufijo[:2]}:{sufijo[2:4]}:{sufijo[4:6]}")
        pagina.get_by_role("button", name="Guardar", exact=True).first.click()
        pagina.wait_for_selector("text=ONT guardada.", timeout=15000)
        pagina.wait_for_timeout(500)
        pagina.screenshot(path=str(salida / "cliente_ont.png"), full_page=True)

        # Historial (auditoría real)
        pagina.get_by_role("tab", name="Historial").click()
        pagina.wait_for_timeout(1000)
        pagina.screenshot(path=str(salida / "cliente_historial.png"), full_page=True)

        print("Cliente creado:", f"Cliente Demo {sufijo}")
        print("Pestañas:", pagina.get_by_role("tab").all_inner_texts())
        navegador.close()

    if errores:
        print("ERRORES:")
        for e in errores:
            print(" -", e)
        return 1
    print(f"OK: clientes, contrato y ONT verificados. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
