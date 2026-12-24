"""Smoke: las propiedades del armario deben abrir en la isla React, no en el legacy."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8026/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--armario", type=int, default=3)
    ap.add_argument("--out", default="docs/depuracion/armario_css")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []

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

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
        pagina.wait_for_timeout(4000)
        errores.clear()

        pagina.evaluate(
            "(id) => window.__e2eApp.ui.openArmarioProps(id)",
            args.armario,
        )
        pagina.wait_for_timeout(1500)
        texto = pagina.evaluate(
            "() => (document.querySelector('#shadcn-islands-root')?.innerText || '')"
        )
        legacy = pagina.locator("#popPropArmarioOverlay").count()
        if "POP / ARMARIO" not in texto:
            fallos.append("La isla de propiedades del armario no abrió")
        if "Información" not in texto and "INFORMACIÓN" not in texto:
            fallos.append("No se ve la pestaña Información de la isla")
        if legacy:
            fallos.append("Se abrió el modal legacy (popPropArmarioOverlay)")
        pagina.screenshot(path=str(salida / "01_props_armario.png"), full_page=True)

        # Cerrar por el puente de la isla.
        pagina.evaluate("() => { try { window.__e2eApp.ui.closeArmarioProps(); } catch(_) {} }")
        pagina.wait_for_timeout(500)

        if errores:
            fallos.extend(errores)
        navegador.close()

    if fallos:
        print("ERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"OK: propiedades del armario usan la isla React. Captura en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
