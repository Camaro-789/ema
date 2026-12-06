"""Verificación visual/manual de la Fase 1 con Playwright.

Uso:
    cd backend
    python tests/e2e/herramientas/verificar_login_fase1.py \
        --url http://127.0.0.1:8010 --username admin --password admin12345

Requiere `playwright` y el navegador Chromium instalado:
    python -m playwright install chromium
"""
from __future__ import annotations

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8010/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="admin12345")
    parser.add_argument("--out", default="docs/fase1")
    args = parser.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    errores: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("console", lambda msg: errores.append(f"console: {msg.text}")
                  if msg.type == "error" else None)

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)

        # Login
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.screenshot(path=str(salida / "login.png"), full_page=True)

        # Los 401 de la carga previa al login no cuentan: limpiamos y luego
        # comprobamos que la sesión autenticada no genere errores nuevos.
        errores.clear()
        pagina.click('button[type="submit"]')

        # Después del reload debe aparecer la app y el menú de usuario.
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.wait_for_timeout(6000)
        menu = pagina.locator("#auth-user-mount").inner_text()
        if not menu.strip():
            errores.append("El menú de usuario está vacío.")

        try:
            pagina.wait_for_function(
                "() => { const s = document.querySelector('#project-manager-mount select'); return s && s.options.length > 0; }",
                timeout=15000,
            )
        except Exception:
            errores.append("Los proyectos no cargaron después del login (posible 401).")

        pagina.screenshot(path=str(salida / "mapa.png"), full_page=True)

        # Menú de usuario y pantalla de administración.
        pagina.click("#auth-user-mount button")
        pagina.wait_for_selector("text=Usuarios y roles", timeout=5000)
        pagina.screenshot(path=str(salida / "menu_usuario.png"), full_page=True)
        pagina.get_by_text("Usuarios y roles", exact=True).first.click()
        pagina.wait_for_selector("text=Administración de accesos al sistema", timeout=10000)
        pagina.wait_for_timeout(1000)
        pagina.screenshot(path=str(salida / "usuarios.png"), full_page=True)

        print("Menú usuario:", " ".join(menu.split()))
        print("Canvas mapa:", pagina.locator("canvas.maplibregl-canvas").count())
        navegador.close()

    if errores:
        print("ERRORES:")
        for e in errores:
            print(" -", e)
        return 1

    print(f"OK: login y mapa verificados. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
