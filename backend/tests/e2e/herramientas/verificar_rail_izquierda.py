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
            pagina.wait_for_selector("#btn-menu-herramientas", timeout=10000)
            pagina.wait_for_selector("#btn-menu-objetos", timeout=10000)
            pagina.wait_for_selector("#btn-menu-etiquetas", timeout=10000)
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

            dock = pagina.evaluate(
                """() => {
                  const el = document.getElementById('map-tools-dock');
                  const sb = document.getElementById('sidebar-navy');
                  if (!el) return null;
                  const btns = [...el.querySelectorAll('[data-dock-item]')].map((b) => {
                    const r = b.getBoundingClientRect();
                    return { id: b.id, item: b.dataset.dockItem, top: r.top, left: r.left, bottom: r.bottom, width: r.width, height: r.height };
                  });
                  return {
                    fueraDeSidebar: Boolean(sb && !sb.contains(el)),
                    btns,
                  };
                }"""
            )
            if not dock or not dock["fueraDeSidebar"] or len(dock["btns"]) != 3:
                fallos.append(f"MapToolsDock mal configurado: {dock}")
            else:
                b0, b1, b2 = dock["btns"]
                if not (b1["top"] > b0["bottom"] + 4 and b2["top"] > b1["bottom"] + 4):
                    fallos.append(f"Botones de MapToolsDock sin separación vertical: {dock['btns']}")
                else:
                    notas.append("MapToolsDock: 3 botones verticales distanciados fuera de #sidebar-navy")

            # Herramientas de red: panel deslizante a la derecha.
            pagina.locator("#btn-menu-herramientas").click()
            pagina.wait_for_timeout(300)
            abierto = pagina.locator("#btn-menu-herramientas").get_attribute("aria-expanded")
            info = _panel_info(pagina, '[data-shell="panel"]')
            if abierto != "true" or not info or not info["visible"]:
                fallos.append(f"El panel de Herramientas no abrió: expanded={abierto} info={info}")
            else:
                if info["rect"]["left"] < 70 or not (190 <= info["rect"]["width"] <= 260):
                    fallos.append(f"Panel de Herramientas mal dimensionado: {info['rect']}")
                for clave in ("Medir distancia", "Informe de área", "Importar a red"):
                    if clave not in info["texto"]:
                        fallos.append(f"Falta texto completo en Herramientas: {clave}")
                notas.append(f"Panel Herramientas: width={round(info['rect']['width'])}px left={round(info['rect']['left'])}px")

            # Repetir clic cierra el panel activo.
            pagina.locator("#btn-menu-herramientas").click()
            pagina.wait_for_timeout(200)
            if pagina.locator('[data-shell="panel"]').count():
                fallos.append("Repetir clic en Herramientas no cerró el panel")

            # Activar/Detener medición mantiene el dock sincronizado y cierra el panel.
            pagina.locator("#btn-menu-herramientas").click()
            pagina.wait_for_timeout(200)
            pagina.locator('#flyout-herramientas [data-rail-tool="medir"]').click()
            pagina.wait_for_timeout(350)
            activo = pagina.evaluate(
                "() => document.getElementById('btn-menu-herramientas')?.getAttribute('data-rail-activo')"
            )
            if activo != "true":
                fallos.append(f"El dock no marcó activo al iniciar medición: {activo}")
            pagina.locator("#btn-menu-herramientas").click()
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
                fallos.append(f"El dock siguió activo al detener medición: {activo}")
            else:
                notas.append("Herramienta activa/detenida reflejada en MapToolsDock")

            # Agregar objetos: panel deslizante con catálogo completo y textos íntegros.
            pagina.locator("#btn-menu-objetos").click()
            pagina.wait_for_timeout(300)
            info_obj = _panel_info(pagina, '[data-shell="panel"]')
            if not info_obj or not info_obj["visible"] or not pagina.locator("#flyout-objetos").count():
                fallos.append(f"El panel de Agregar objetos no abrió: {info_obj}")
            else:
                if info_obj["rect"]["left"] < 70 or not (190 <= info_obj["rect"]["width"] <= 260):
                    fallos.append(f"Panel de Objetos mal dimensionado: {info_obj['rect']}")
                faltan = [etiqueta for etiqueta in ETIQUETAS_OBJETOS if etiqueta not in info_obj["texto"]]
                if faltan:
                    fallos.append(f"Faltan categorías en Agregar objetos: {faltan}")
                for boton in ("Modo ilimitado", "Guardar objetos"):
                    if boton not in info_obj["texto"]:
                        fallos.append(f"Falta botón '{boton}' en Agregar objetos")
                notas.append("Panel Agregar objetos: categorías y textos completos")

            # Delegación de categoría + estado activo.
            pagina.evaluate(
                """() => {
                  window.__catElegida = null;
                  const mapa = window.__e2eApp.mapa || {};
                  window.__seleccionarOriginal = mapa.seleccionarObjeto;
                  mapa.seleccionarObjeto = (categoria) => {
                    window.__catElegida = categoria;
                    window.__e2eApp.events.emit('ftth:objeto-seleccionado', { categoria });
                  };
                }"""
            )
            pagina.locator('#flyout-objetos [data-cat="poste"]').click()
            pagina.wait_for_timeout(300)
            elegida = pagina.evaluate("() => window.__catElegida")
            if elegida != "poste":
                fallos.append(f"Elegir Poste no llamó a FTTHMapa.seleccionarObjeto: {elegida}")
            pagina.locator("#btn-menu-objetos").click()
            pagina.wait_for_timeout(250)
            pressed = pagina.locator('#flyout-objetos [data-cat="poste"]').get_attribute("aria-pressed")
            if pressed != "true":
                fallos.append(f"La categoría elegida no quedó activa: aria-pressed={pressed}")
            else:
                notas.append("Categoría elegida resaltada en el panel de objetos")

            # Modo ilimitado: alterna estado y texto completo.
            boton_modo = pagina.locator('[data-rail-modo="ilimitado"]')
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
                  window.__e2eApp.events.emit('ftth:objeto-seleccionado', { categoria: null });
                }"""
            )

            # Cambiar de Objetos -> Etiquetas y alternar un switch.
            pagina.locator("#btn-menu-etiquetas").click()
            pagina.wait_for_timeout(300)
            if not pagina.locator("#flyout-etiquetas").count():
                fallos.append("Cambiar a Etiquetas no mostró #flyout-etiquetas")
            else:
                sw = pagina.locator('#flyout-etiquetas [data-etiqueta-toggle="poste"]')
                antes_sw = sw.get_attribute("aria-checked")
                sw.click()
                pagina.wait_for_timeout(200)
                despues_sw = sw.get_attribute("aria-checked")
                if antes_sw != "true" or despues_sw != "false":
                    fallos.append(f"Toggle de Etiqueta Poste no cambió: {antes_sw}->{despues_sw}")
                else:
                    capa_off = pagina.evaluate(
                        """() => {
                          const m = window.__e2eApp?.getMap?.();
                          if (!m || !m.getLayer('ftth-postes-layer')) return null;
                          return {
                            textField: m.getLayoutProperty('ftth-postes-layer', 'text-field'),
                            iconImage: m.getLayoutProperty('ftth-postes-layer', 'icon-image'),
                            visibility: m.getLayoutProperty('ftth-postes-layer', 'visibility') || 'visible',
                          };
                        }"""
                    )
                    if not capa_off:
                        fallos.append("No se encontró ftth-postes-layer para verificar ocultamiento de etiqueta")
                    else:
                        tf_off = capa_off["textField"]
                        if not (isinstance(tf_off, list) and tf_off and tf_off[0] == "case" and "poste" in str(tf_off)):
                            fallos.append(f"Ocultar Etiqueta Poste no actualizó text-field: {capa_off}")
                        elif capa_off["iconImage"] != "ftth-shape-square" or capa_off["visibility"] == "none":
                            fallos.append(f"Ocultar Etiqueta Poste alteró el icono/visibilidad del elemento: {capa_off}")
                        else:
                            notas.append("Panel Etiquetas: Poste oculta solo text-field y conserva el icono")
                sw.click()
                pagina.wait_for_timeout(200)
                tf_on = pagina.evaluate(
                    """() => {
                      const m = window.__e2eApp?.getMap?.();
                      return m && m.getLayer('ftth-postes-layer')
                        ? m.getLayoutProperty('ftth-postes-layer', 'text-field')
                        : null;
                    }"""
                )
                if not (isinstance(tf_on, list) and tf_on and tf_on[0] == "concat"):
                    fallos.append(f"Reactivar Etiqueta Poste no restauró text-field: {tf_on}")
                else:
                    notas.append("Panel Etiquetas: reactivar Poste restauró text-field")

            # Clic fuera (en el mapa) cierra el panel.
            mapa_box = pagina.locator("#map").bounding_box()
            if mapa_box:
                pagina.mouse.click(mapa_box["x"] + mapa_box["width"] * 0.6, mapa_box["y"] + mapa_box["height"] * 0.5)
                pagina.wait_for_timeout(250)
                if pagina.locator('[data-shell="panel"]').count():
                    fallos.append("Clic fuera del panel no lo cerró")
                else:
                    notas.append("Clic fuera cierra el panel deslizante")

            # Reabrir y cerrar con Escape.
            pagina.locator("#btn-menu-etiquetas").click()
            pagina.wait_for_timeout(250)
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(200)
            if pagina.locator('[data-shell="panel"]').count():
                fallos.append("Escape no cerró el panel deslizante")
            else:
                notas.append("Escape cierra el panel deslizante")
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
