"""Verificación de la delegación del host legacy (Fase F).

Comprueba en el navegador que:
- no queda ningún atributo onclick en el DOM;
- el acceso "+" del rail (isla ObjectDockIsland) abre/cierra su flyout;
- una categoría llama a FTTHMapa.seleccionarObjeto sin onclick;
- el botón de ilimitados cambia de estado en la isla.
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

        if pagina.locator("#techDock").count():
            fallos.append("El dock legacy #techDock sigue en el DOM")

        # Acceso "+" del rail: abre/cierra el flyout de objetos.
        item = pagina.locator("#btn-menu-objetos")
        abierto_antes = item.evaluate("el => el.classList.contains('open')")
        item.locator(".oz-rail-trigger").click()
        pagina.wait_for_timeout(300)
        abierto_despues = item.evaluate("el => el.classList.contains('open')")
        visible_flyout = pagina.locator("#flyout-objetos").is_visible()
        if abierto_antes == abierto_despues or not visible_flyout:
            fallos.append("El botón + del rail no abrió el flyout de objetos")
        notas.append(f"Flyout de objetos: abierto {abierto_antes} -> {abierto_despues} (visible={visible_flyout})")

        # Delegación de categoría: interceptar el contrato del mapa.
        pagina.evaluate(
            """() => {
              window.__catElegida = null;
              const mapa = window.FTTHMapa || {};
              window.__seleccionarOriginal = mapa.seleccionarObjeto;
              mapa.seleccionarObjeto = (cat) => { window.__catElegida = cat; };
            }"""
        )
        pagina.locator('#flyout-objetos [data-cat="poste"]').click()
        pagina.wait_for_timeout(350)
        elegida = pagina.evaluate("() => window.__catElegida")
        if elegida != "poste":
            fallos.append(f"La categoría Poste no llamó a seleccionarObjeto (recibió {elegida})")
        notas.append(f"Categoría delegada: {elegida}")
        pagina.evaluate(
            """() => {
              const mapa = window.FTTHMapa || {};
              if (window.__seleccionarOriginal) mapa.seleccionarObjeto = window.__seleccionarOriginal;
            }"""
        )

        # Modo ilimitado: botón shadcn de la isla, estado aria-pressed.
        item.locator(".oz-rail-trigger").click()
        pagina.wait_for_timeout(200)
        boton_modo = pagina.locator('#flyout-objetos [data-rail-modo="ilimitado"]')
        activo_antes = boton_modo.get_attribute("aria-pressed") == "true"
        boton_modo.click()
        pagina.wait_for_timeout(300)
        activo_despues = boton_modo.get_attribute("aria-pressed") == "true"
        if activo_antes == activo_despues:
            fallos.append("El botón de ilimitados no cambió de estado")
        notas.append(f"Ilimitado activo: {activo_antes} -> {activo_despues}")
        # Dejar el modo en uno solo para no afectar al resto de la sesión.
        if activo_despues:
            boton_modo.click()
            pagina.wait_for_timeout(150)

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
