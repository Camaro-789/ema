"""E2E del rail izquierdo: Tipos, Herramientas de red y Agregar objetos.

Comprueba en el navegador real:
- Los accesos del rail usan el mismo motor visual (.oz-rail-item / flyout lateral)
  y miden 32x32 como el resto de iconos de la barra.
- El dock legacy #techDock ya no está en el DOM.
- Los flyouts de Herramientas y Agregar objetos muestran textos completos, sin
  recortes ni desbordes sobre la barra, y sus acciones delegan en los contratos
  globales del mapa.
- El estado activo (herramienta o categoría) se refleja en el rail.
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

ETIQUETAS_OBJETOS = (
    "Poste",
    "Caja NAP",
    "Manga",
    "Ducto",
    "Splitter",
    "Switch",
    "ODF",
    "Fusión",
    "Luminaria",
    "Armario",
    "OLT",
    "Cable",
    "Cliente",
)


def _login(pagina, url: str, usuario: str, password: str) -> None:
    pagina.goto(url, wait_until="domcontentloaded")
    pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
    pagina.fill('input[autocomplete="username"]', usuario)
    pagina.fill('input[autocomplete="current-password"]', password)
    pagina.click('button[type="submit"]')
    pagina.wait_for_selector("#auth-user-mount", timeout=30000)
    pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
    pagina.wait_for_function(
        "() => { const m = window.__e2eApp?.getMap?.(); return !!(m && m.isStyleLoaded && m.isStyleLoaded()); }",
        timeout=30000,
    )
    pagina.wait_for_timeout(2200)


def _panel_info(pagina, selector: str) -> dict:
    return pagina.evaluate(
        """(selector) => {
          const panel = document.querySelector(selector);
          if (!panel) return null;
          const r = panel.getBoundingClientRect();
          const labels = [...panel.querySelectorAll('.oz-label')].map((label) => {
            const lr = label.getBoundingClientRect();
            return {
              texto: label.textContent || '',
              recortado: label.scrollWidth > label.clientWidth + 1,
              dentroDelPanel: lr.left >= r.left - 1 && lr.right <= r.right + 1,
            };
          });
          return {
            rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
            visible: getComputedStyle(panel).display !== 'none',
            labels,
            texto: panel.innerText,
          };
        }""",
        selector,
    )


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8077/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/rail_izquierda")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()
        pageerrors: list[str] = []
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))

        _login(pagina, args.url, args.username, args.password)
        try:
            pagina.wait_for_selector("#btn-menu-herramientas .oz-rail-trigger", timeout=10000)
            pagina.wait_for_selector("#btn-menu-objetos .oz-rail-trigger", timeout=10000)
            pagina.wait_for_selector("#btn-menu-tipos .oz-rail-trigger", timeout=10000)
            pagina.wait_for_timeout(300)

            legacy = pagina.evaluate(
                """() => ({
                  techDock: Boolean(document.getElementById('techDock')),
                  techPanel: Boolean(document.querySelector('.tech-panel')),
                })"""
            )
            if legacy["techDock"] or legacy["techPanel"]:
                fallos.append(f"Sigue habiendo HTML del dock legacy: {legacy}")
            else:
                notas.append("Dock legacy #techDock retirado del DOM")

            rail = pagina.evaluate(
                """() => {
                  const nav = document.querySelector('#sidebar-navy .oz-rail-items');
                  const items = [...document.querySelectorAll('#sidebar-navy .oz-rail-item')].map((el) => {
                    const r = el.getBoundingClientRect();
                    const svg = el.querySelector(':scope > .oz-rail-trigger svg, :scope > svg');
                    const ico = el.querySelector(':scope > .oz-rail-trigger i, :scope > i');
                    const sr = svg ? svg.getBoundingClientRect() : null;
                    return {
                      id: el.id || el.dataset.rail || null,
                      w: Math.round(r.width), h: Math.round(r.height),
                      iconoW: sr ? Math.round(sr.width) : null,
                      iconoH: sr ? Math.round(sr.height) : null,
                      tieneIcono: Boolean(svg || ico),
                    };
                  });
                  return {
                    items,
                    navOverflowX: nav ? nav.scrollWidth - nav.clientWidth : null,
                    sidebarW: document.getElementById('sidebar-navy')?.getBoundingClientRect().width,
                  };
                }"""
            )
            malos = [
                i for i in rail["items"]
                if abs(i["w"] - 32) > 1 or abs(i["h"] - 32) > 1 or not i["tieneIcono"]
                or (i["iconoW"] is not None and abs(i["iconoW"] - 15) > 1)
            ]
            if malos:
                fallos.append(f"Accesos del rail con tamaño/icono inconsistentes: {malos}")
            if rail["navOverflowX"] and rail["navOverflowX"] > 1:
                fallos.append(f"El rail tiene desbordamiento horizontal: {rail['navOverflowX']}px")
            notas.append(f"Rail: {len(rail['items'])} accesos de 32x32 con iconos del mismo motor")

            # Herramientas de red: flyout lateral completo, sin recorte.
            pagina.locator("#btn-menu-herramientas .oz-rail-trigger").click()
            pagina.wait_for_timeout(350)
            abierto = pagina.locator("#btn-menu-herramientas").evaluate("el => el.classList.contains('open')")
            info = _panel_info(pagina, "#flyout-herramientas")
            if not abierto or not info or not info["visible"]:
                fallos.append(f"El flyout de Herramientas no abrió: abierto={abierto} info={info}")
            else:
                if info["rect"]["left"] < 38 or info["rect"]["width"] < 220:
                    fallos.append(f"Flyout de Herramientas mal dimensionado: {info['rect']}")
                for clave in ("Medir distancia", "Informe de área"):
                    if clave not in info["texto"]:
                        fallos.append(f"Falta texto completo en Herramientas: {clave}")
                recortados = [l for l in info["labels"] if l["recortado"] or not l["dentroDelPanel"]]
                if recortados:
                    fallos.append(f"Textos recortados en Herramientas: {recortados}")
                else:
                    notas.append("Flyout Herramientas: lateral, textos completos sin recorte")

            # Activar/Detener medición mantiene el rail sincronizado.
            pagina.locator('#flyout-herramientas [data-rail-tool="medir"]').click()
            pagina.wait_for_timeout(350)
            activo = pagina.evaluate(
                "() => document.getElementById('btn-menu-herramientas')?.getAttribute('data-rail-activo')"
            )
            if activo != "true":
                fallos.append(f"El rail no marcó activo al iniciar medición: {activo}")
            pagina.locator("#btn-menu-herramientas .oz-rail-trigger").click()
            pagina.wait_for_timeout(250)
            texto_medir = pagina.locator('#flyout-herramientas [data-rail-tool="medir"]').inner_text()
            if "Detener medición" not in texto_medir:
                fallos.append(f"La opción de medición activa no muestra texto completo: {texto_medir!r}")
            pagina.locator('#flyout-herramientas [data-rail-tool="medir"]').click()
            pagina.wait_for_timeout(300)
            activo = pagina.evaluate(
                "() => document.getElementById('btn-menu-herramientas')?.getAttribute('data-rail-activo')"
            )
            if activo != "false":
                fallos.append(f"El rail siguió activo al detener medición: {activo}")
            else:
                notas.append("Herramienta activa/detenida reflejada en el rail")

            # Agregar objetos: flyout con catálogo completo y textos íntegros.
            pagina.locator("#btn-menu-objetos .oz-rail-trigger").click()
            pagina.wait_for_timeout(350)
            info_obj = _panel_info(pagina, "#flyout-objetos")
            if not info_obj or not info_obj["visible"]:
                fallos.append(f"El flyout de Agregar objetos no abrió: {info_obj}")
            else:
                if info_obj["rect"]["left"] < 38 or info_obj["rect"]["width"] < 250:
                    fallos.append(f"Flyout de Objetos mal dimensionado: {info_obj['rect']}")
                faltan = [etiqueta for etiqueta in ETIQUETAS_OBJETOS if etiqueta not in info_obj["texto"]]
                if faltan:
                    fallos.append(f"Faltan categorías en Agregar objetos: {faltan}")
                recortados = [l for l in info_obj["labels"] if l["recortado"] or not l["dentroDelPanel"]]
                if recortados:
                    fallos.append(f"Textos recortados en Agregar objetos: {recortados}")
                for boton in ("Modo ilimitado", "Guardar objetos"):
                    if boton not in info_obj["texto"]:
                        fallos.append(f"Falta botón '{boton}' en Agregar objetos")
                notas.append("Flyout Agregar objetos: categorías y textos completos sin recorte")

            # Delegación de categoría + estado activo en el flyout.
            pagina.evaluate(
                """() => {
                  window.__catElegida = null;
                  const mapa = window.__e2eApp.mapa || {};
                  window.__seleccionarOriginal = mapa.seleccionarObjeto;
                  mapa.seleccionarObjeto = (categoria) => {
                    window.__catElegida = categoria;
                    document.dispatchEvent(new CustomEvent('ftth:objeto-seleccionado', { detail: { categoria } }));
                  };
                }"""
            )
            pagina.locator('#flyout-objetos [data-cat="poste"]').click()
            pagina.wait_for_timeout(300)
            elegida = pagina.evaluate("() => window.__catElegida")
            if elegida != "poste":
                fallos.append(f"Elegir Poste no llamó a FTTHMapa.seleccionarObjeto: {elegida}")
            pagina.locator("#btn-menu-objetos .oz-rail-trigger").click()
            pagina.wait_for_timeout(250)
            pressed = pagina.locator('#flyout-objetos [data-cat="poste"]').get_attribute("aria-pressed")
            if pressed != "true":
                fallos.append(f"La categoría elegida no quedó activa en el flyout: aria-pressed={pressed}")
            else:
                notas.append("Categoría elegida resaltada en el flyout de objetos")

            # Modo ilimitado: alterna estado y texto completo.
            boton_modo = pagina.locator('#flyout-objetos [data-rail-modo="ilimitado"]')
            antes = boton_modo.get_attribute("aria-pressed")
            boton_modo.click()
            pagina.wait_for_timeout(250)
            despues = boton_modo.get_attribute("aria-pressed")
            texto_modo = boton_modo.inner_text()
            if antes == despues or "Ilimitado activo" not in texto_modo:
                fallos.append(f"Modo ilimitado no alternó correctamente: {antes}->{despues} texto={texto_modo!r}")
            boton_modo.click()
            pagina.wait_for_timeout(150)

            pagina.evaluate(
                """() => {
                  const mapa = window.__e2eApp.mapa || {};
                  if (window.__seleccionarOriginal) mapa.seleccionarObjeto = window.__seleccionarOriginal;
                  document.dispatchEvent(new CustomEvent('ftth:objeto-seleccionado', { detail: { categoria: null } }));
                }"""
            )
            # Cerrar flyout con Escape.
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(200)
            pagina.screenshot(path=str(salida / "rail_izquierda.jpg"), type="jpeg", quality=88)
        finally:
            if pageerrors:
                fallos.extend(f"pageerror: {t[:200]}" for t in pageerrors[:3])
            navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: rail izquierdo con Tipos, Herramientas y Agregar objetos en el motor React.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
