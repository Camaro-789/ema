"""Verifica los motores de estilo compartidos: PanelShell, ModalShell y WindowShell.

- Propiedades de Fibra usa PanelShell + shadcn Select/Checkbox/Textarea.
- TypePicker usa ModalShell (Radix Dialog) con cabecera estándar.
- WindowShell sigue funcionando con la cabecera compartida ShellHeader.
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


def _login(pagina, url: str, usuario: str, password: str) -> None:
    pagina.goto(url, wait_until="domcontentloaded")
    pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
    pagina.fill('input[autocomplete="username"]', usuario)
    pagina.fill('input[autocomplete="current-password"]', password)
    pagina.click('button[type="submit"]')
    pagina.wait_for_selector("#auth-user-mount", timeout=30000)
    pagina.wait_for_function(
        "() => window.map && window.map.isStyleLoaded && window.map.isStyleLoaded()",
        timeout=30000,
    )
    pagina.wait_for_timeout(2500)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8072/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--cable-id", type=int, default=7)
    ap.add_argument("--out", default="docs/depuracion/motor_estilo")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()

        consola: list[str] = []
        pageerrors: list[str] = []
        pagina.on(
            "console",
            lambda m: consola.append(m.text) if m.type == "error" else None,
        )
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))

        _login(pagina, args.url, args.username, args.password)
        consola.clear()
        pageerrors.clear()

        # 1. PanelShell: Propiedades de Fibra
        pagina.evaluate(
            "(id) => window.ShadcnIslands.openFiberInspector(id)", args.cable_id
        )
        pagina.wait_for_selector('[data-shell="panel"]', timeout=15000)
        pagina.wait_for_function(
            "() => { const p = document.querySelector('[data-shell=\"panel\"]');"
            " return p && !p.innerText.includes('Cargando...'); }",
            timeout=15000,
        )
        pagina.wait_for_timeout(400)
        panel_info = pagina.evaluate(
            """() => {
              const p = document.querySelector('[data-shell="panel"]');
              const header = p && p.querySelector('header');
              return {
                header: header ? header.innerText : '',
                width: p ? p.getBoundingClientRect().width : 0,
                z: p ? Number(getComputedStyle(p).zIndex) : 0,
                selects: p ? p.querySelectorAll('button[role="combobox"]').length : 0,
                textareas: p ? p.querySelectorAll('textarea').length : 0,
              };
            }"""
        )
        notas.append(f"PanelShell: {panel_info}")
        if "PROPIEDADES DE FIBRA" not in panel_info["header"].upper():
            fallos.append("La cabecera de Propiedades de Fibra no muestra el eyebrow")
        if panel_info["width"] < 400:
            fallos.append(f"Ancho de panel inesperado: {panel_info['width']}")
        if panel_info["selects"] < 4:
            fallos.append(f"Faltan selects shadcn en Propiedades de Fibra: {panel_info['selects']}")
        if panel_info["textareas"] < 1:
            fallos.append("No se renderizó el Textarea de observaciones")
        pagina.screenshot(path=str(salida / "01_propiedades_fibra.png"))

        # Select Radix por encima del panel (z-index) y cambio de valor
        triggers = pagina.locator('[data-shell="panel"] button[role="combobox"]')
        triggers.nth(1).click()
        pagina.wait_for_selector('[role="listbox"]', timeout=5000)
        listbox = pagina.evaluate(
            """() => {
              const p = document.querySelector('[data-shell="panel"]');
              const l = document.querySelector('[role="listbox"]');
              return {
                panelZ: p ? Number(getComputedStyle(p).zIndex) : 0,
                listZ: l ? Number(getComputedStyle(l).zIndex) || 0 : 0,
                options: [...document.querySelectorAll('[role="option"]')].map(o => o.innerText.trim()),
              };
            }"""
        )
        notas.append(f"Select Nivel abierto: {listbox}")
        if listbox["listZ"] < listbox["panelZ"]:
            fallos.append(f"El Select se abre bajo el panel: {listbox}")
        if "Acceso (Drop)" not in listbox["options"]:
            fallos.append(f"No aparecen las opciones de Nivel: {listbox['options']}")
        pagina.screenshot(path=str(salida / "02_select_nivel.png"))
        pagina.get_by_role("option", name="Acceso (Drop)").click()
        pagina.wait_for_timeout(300)
        if "Acceso (Drop)" not in triggers.nth(1).inner_text():
            fallos.append("El Select de Nivel no actualizó su valor")
        if pagina.locator('[data-shell="panel"]').count() != 1:
            fallos.append("El panel se cerró al elegir una opción del Select")

        # Tabs y cierre con Escape
        pagina.get_by_role("tab", name="Ruta de fibra").click()
        pagina.wait_for_timeout(400)
        if "RUTA DE FIBRA" not in pagina.locator('[data-shell="panel"]').inner_text().upper():
            fallos.append("No se abrió la pestaña Ruta de fibra")
        pagina.screenshot(path=str(salida / "03_ruta_fibra.png"))
        pagina.keyboard.press("Escape")
        pagina.wait_for_timeout(350)
        if pagina.locator('[data-shell="panel"]').count() != 0:
            fallos.append("Escape no cerró el PanelShell")

        # 2. ModalShell: TypePicker con Radix Dialog
        pagina.evaluate(
            """() => {
              window.__pickedTipo = null;
              window.ShadcnIslands.openTypePicker({
                categoria: 'poste',
                tipos: [
                  {id: 1, nombre_id: 'Poste 8 m', color_mapa: '#3388ff', propiedades: {altura_m: 8}},
                  {id: 10, nombre_id: 'Poste 10 m', color_mapa: '#0ea5e9', propiedades: {altura_m: 10}},
                  {id: 21, nombre_id: 'Poste 12 m reforzado', color_mapa: '#f59e0b', propiedades: {altura_m: 12}},
                ],
                onSelect: (t) => { window.__pickedTipo = t; },
              });
            }"""
        )
        pagina.wait_for_selector('[role="dialog"]', timeout=10000)
        pagina.wait_for_timeout(300)
        modal_info = pagina.evaluate(
            """() => {
              const d = document.querySelector('[role="dialog"]');
              return {
                text: d ? d.innerText : '',
                z: d ? Number(getComputedStyle(d).zIndex) : 0,
                width: d ? d.getBoundingClientRect().width : 0,
                hasClose: !!(d && d.querySelector('[data-shell-close]')),
              };
            }"""
        )
        notas.append(f"ModalShell: {modal_info}")
        if "CATÁLOGO DE PLANTILLAS" not in modal_info["text"].upper():
            fallos.append("El ModalShell no muestra el eyebrow")
        if "Poste 12 m reforzado" not in modal_info["text"]:
            fallos.append("El ModalShell no lista los tipos recibidos")
        if modal_info["z"] < 550000:
            fallos.append(f"z-index del ModalShell demasiado bajo: {modal_info['z']}")
        if not modal_info["hasClose"]:
            fallos.append("El ModalShell no tiene botón de cierre compartido")
        pagina.screenshot(path=str(salida / "04_type_picker.png"))

        pagina.get_by_text("Poste 10 m", exact=True).click()
        pagina.wait_for_timeout(350)
        picked = pagina.evaluate("window.__pickedTipo")
        if not picked or picked.get("id") != 10:
            fallos.append(f"Selección del TypePicker incorrecta: {picked}")
        if pagina.locator('[role="dialog"]').count() != 0:
            fallos.append("El ModalShell no se cerró al seleccionar")

        # Reabrir y cerrar con Escape
        pagina.evaluate(
            """() => window.ShadcnIslands.openTypePicker({
              categoria: 'poste',
              tipos: [{id: 1, nombre_id: 'Poste 8 m'}],
              onSelect: () => {},
            })"""
        )
        pagina.wait_for_selector('[role="dialog"]', timeout=10000)
        pagina.keyboard.press("Escape")
        pagina.wait_for_timeout(350)
        if pagina.locator('[role="dialog"]').count() != 0:
            fallos.append("Escape no cerró el ModalShell")

        # 3. WindowShell sigue usando la cabecera compartida
        pagina.evaluate("window.ShadcnIslands.openPersonalizacion('colores')")
        pagina.wait_for_selector(".window-shell-header", timeout=10000)
        pagina.wait_for_timeout(600)
        header_ws = pagina.locator(".window-shell-header").first.inner_text()
        notas.append(f"WindowShell: {header_ws.splitlines()[:2]}")
        if "PERSONALIZACIÓN DE RED" not in header_ws.upper():
            fallos.append(f"WindowShell perdió su cabecera: {header_ws[:120]}")
        pagina.screenshot(path=str(salida / "05_window_shell.png"))
        pagina.evaluate("window.ShadcnIslands.closePersonalizacion()")
        pagina.wait_for_timeout(300)

        if consola:
            fallos.extend(f"console.error: {t}" for t in consola[:5])
        if pageerrors:
            fallos.extend(f"pageerror: {t}" for t in pageerrors[:5])

        navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: PanelShell, ModalShell y WindowShell funcionando con estilo compartido.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
