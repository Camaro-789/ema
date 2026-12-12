"""Verificación de la delegación del host legacy (Fase F).

Comprueba en el navegador que:
- no queda ningún atributo onclick en el DOM;
- el panel de objetos abre/cierra por data-action;
- una celda de categoría llama a FTTHMapa.seleccionarObjeto sin onclick.
"""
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
    ap.add_argument("--url", default="http://127.0.0.1:8033/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/fase_f")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("dialog", lambda d: d.accept())

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.wait_for_timeout(4000)
        errores.clear()

        inline = pagina.evaluate("() => document.querySelectorAll('[onclick]').length")
        if inline:
            fallos.append(f"Quedan {inline} atributos onclick en el DOM")
        notas.append(f"onclick en DOM: {inline}")

        # Panel de objetos: data-action="toggle-panel-objetos"
        minimo_antes = pagina.evaluate("() => document.getElementById('techPanel').classList.contains('min')")
        pagina.locator("#techToggle").click()
        pagina.wait_for_timeout(400)
        minimo_despues = pagina.evaluate("() => document.getElementById('techPanel').classList.contains('min')")
        if minimo_antes == minimo_despues:
            fallos.append("El botón + no cambió el estado del panel de objetos")
        notas.append(f"Panel de objetos: min {minimo_antes} → {minimo_despues}")

        # Delegación de categoría: interceptar el contrato del mapa.
        pagina.evaluate(
            """() => {
              window.__catElegida = null;
              const mapa = window.FTTHMapa || {};
              window.__seleccionarOriginal = mapa.seleccionarObjeto;
              mapa.seleccionarObjeto = (cat) => { window.__catElegida = cat; };
            }"""
        )
        pagina.locator('#objectGroup [data-cat="poste"]').click()
        pagina.wait_for_timeout(400)
        elegida = pagina.evaluate("() => window.__catElegida")
        if elegida != "poste":
            fallos.append(f"La celda POSTE no llamó a seleccionarObjeto (recibió {elegida})")
        notas.append(f"Categoría delegada: {elegida}")
        pagina.evaluate(
            """() => {
              const mapa = window.FTTHMapa || {};
              if (window.__seleccionarOriginal) mapa.seleccionarObjeto = window.__seleccionarOriginal;
            }"""
        )

        # Modo ilimitado: data-action="toggle-ilimitado"
        activo_antes = pagina.evaluate("() => document.getElementById('techIlimitado').classList.contains('active')")
        pagina.locator("#techIlimitado").click()
        pagina.wait_for_timeout(300)
        activo_despues = pagina.evaluate("() => document.getElementById('techIlimitado').classList.contains('active')")
        if activo_antes == activo_despues:
            fallos.append("El botón de ilimitados no cambió de estado")
        notas.append(f"Ilimitado activo: {activo_antes} → {activo_despues}")

        pagina.screenshot(path=str(salida / "01_delegacion_host.png"), full_page=True)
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
    print(f"\nOK: delegación del host verificada. Captura en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
