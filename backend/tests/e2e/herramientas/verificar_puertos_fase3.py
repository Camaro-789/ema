"""Verificación visual/manual de la Fase 3 (puertos CTO, viabilidad y mapa).

Uso:
    cd backend
    python tests/e2e/herramientas/verificar_puertos_fase3.py \
        --url http://127.0.0.1:8013 --username admin --password 12345678
"""
from __future__ import annotations

import argparse
import re
import uuid
from pathlib import Path

from playwright.sync_api import sync_playwright


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8013/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--out", default="docs/fase3")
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
        pagina.get_by_text("Nuevo cliente", exact=True).first.click()
        pagina.fill('input[placeholder="Nombre completo o razón social"]', f"Cliente CTO {sufijo}")
        pagina.fill('input[placeholder="Calle, número, sector"]', "Calle CTO, Sector Centro")
        pagina.fill('input[placeholder="7.766"]', "7.766")
        pagina.fill('input[placeholder="-72.225"]', "-72.225")
        pagina.get_by_role("button", name="Guardar cliente").click()
        pagina.wait_for_selector("text=Cliente guardado.", timeout=15000)

        pagina.get_by_role("tab", name="CTO / Puerto").click()
        pagina.wait_for_timeout(800)
        pagina.screenshot(path=str(salida / "puertos_vacio.png"), full_page=True)

        # Elegir un CTO con puertos libres.
        pagina.get_by_text("Selecciona CTO...").click()
        pagina.wait_for_timeout(500)
        opciones = pagina.get_by_role("option")
        textos = opciones.all_inner_texts()
        indice = None
        for i, texto in enumerate(textos):
            m = re.search(r"(\d+)/(\d+)\s+libres", texto)
            if m and int(m.group(1)) > 0:
                indice = i
                break
        if indice is None:
            errores.append("No hay CTO con puertos libres en la lista.")
        else:
            opciones.nth(indice).click()
            pagina.wait_for_timeout(500)

            pagina.get_by_text("Selecciona puerto...").click()
            pagina.wait_for_timeout(400)
            puerto = pagina.get_by_role("option").filter(has_text="libre").first
            puerto.click()
            pagina.get_by_role("button", name="Asignar puerto").click()
            pagina.wait_for_selector("text=Puerto asignado.", timeout=15000)
            pagina.wait_for_timeout(500)
            pagina.screenshot(path=str(salida / "puerto_asignado.png"), full_page=True)

            # Liberar
            pagina.get_by_role("button", name="Liberar").first.click()
            pagina.wait_for_selector("text=Puerto liberado.", timeout=15000)
            pagina.wait_for_timeout(500)
            pagina.screenshot(path=str(salida / "puerto_liberado.png"), full_page=True)

            # Viabilidad
            pagina.get_by_role("button", name="Buscar cobertura").click()
            pagina.wait_for_timeout(1500)
            pagina.screenshot(path=str(salida / "viabilidad.png"), full_page=True)

        # Cerrar y comprobar capa de clientes en el mapa.
        pagina.get_by_role("button", name="Cerrar").last.click()
        pagina.wait_for_timeout(2500)
        capa = pagina.evaluate("() => !!window.map.getLayer('ftth-clientes-layer')")
        fuente = pagina.evaluate("() => !!window.map.getSource('ftth-clientes')")
        features = pagina.evaluate("() => window.map.querySourceFeatures('ftth-clientes').length")
        print("Capa clientes:", capa, "| Fuente:", fuente, "| Features:", features)
        if not capa or not fuente:
            errores.append("La capa de clientes no quedó creada en el mapa.")
        pagina.screenshot(path=str(salida / "mapa_clientes.png"), full_page=True)

        print("Cliente:", f"Cliente CTO {sufijo}")
        navegador.close()

    if errores:
        print("ERRORES:")
        for e in errores:
            print(" -", e)
        return 1
    print(f"OK: puertos, viabilidad y capa de clientes verificados. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
