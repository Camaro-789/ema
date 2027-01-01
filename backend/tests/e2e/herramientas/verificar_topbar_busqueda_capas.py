"""E2E de la barra superior mínima, el buscador de coordenadas y las islas React.

Comprueba en navegador real:
- La barra superior ya no tiene botones de importar/exportar/quitar capa; solo
  conserva el buscador de coordenadas (isla React).
- Buscar coordenadas (lat, lon) centra el mapa, deja marcador y valida entradas.
- La única herramienta flotante del mapa es el selector de vista (Calles,
  Satélite, Terreno, Híbrido); no quedan Zoom ni Mi ubicación manuales.
- El panel derecho y el rail izquierdo son islas React; el puente
  FTTHCarpetas delega en LayersIsland y #folders-panel es solo un marcador.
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
    pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
    pagina.wait_for_function(
        "() => { const m = window.__e2eApp?.getMap?.(); return !!(m && m.isStyleLoaded && m.isStyleLoaded()); }",
        timeout=30000,
    )
    pagina.wait_for_timeout(2200)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8081/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default=r"C:\Users\Emanuelito\AppData\Local\Temp\opencode\topbar_busqueda")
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
            # 0. Sin puente global en el window real (solo el facade interno del bundle).
            puente = pagina.evaluate(
                """() => {
                  const claves = ['FTTHMapa','FTTHTipos','FTTHPopPapel','FTTHLuzGlobal','FTTHCarpetas',
                                  'ShadcnIslands','POPNativo','abrirPopNativo','currentProjectId']
                                 .filter((k) => k in window);
                  // `window.map` puede existir como named property del div#map; lo que no debe
                  // existir es la API MapLibre publicada en el window real.
                  if (window.map && typeof window.map.isStyleLoaded === 'function') claves.push('map');
                  return claves;
                }"""
            )
            if puente:
                fallos.append(f"El window real conserva el puente global: {puente}")
            else:
                notas.append("Sin globals FTTH*/ShadcnIslands/map en window (adaptador interno)")

            # 1. Topbar: sin botones legacy, solo buscador de coordenadas.
            topbar = pagina.evaluate(
                """() => ({
                  exportar: !!document.getElementById('btn-export'),
                  importar: !!document.getElementById('btn-import'),
                  quitar: !!document.getElementById('btn-clear'),
                  importarRed: !!document.getElementById('btn-import-red'),
                  file: !!document.getElementById('file-import'),
                  searchMount: !!document.getElementById('coordinate-search-mount'),
                  input: !!document.getElementById('coordinate-search-input'),
                  botones: [...document.querySelectorAll('#topbar button')].map(b => b.innerText.trim()),
                })"""
            )
            for clave in ("exportar", "importar", "quitar", "importarRed", "file"):
                if topbar.get(clave):
                    fallos.append(f"La topbar conserva el control legacy {clave}: {topbar}")
            if not topbar.get("searchMount") or not topbar.get("input"):
                fallos.append(f"Falta el buscador de coordenadas React en la topbar: {topbar}")
            else:
                notas.append(f"Topbar mínima: solo buscador de coordenadas y usuario ({topbar.get('botones')})")

            # 2. Buscador de coordenadas: centra, marca y valida.
            busqueda = pagina.evaluate(
                """async () => {
                  const input = document.getElementById('coordinate-search-input');
                  const setVal = (v) => {
                    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
                    setter.call(input, v);
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                  };
                  const form = input.closest('form');
                  setVal('texto inválido');
                  form.requestSubmit();
                  await new Promise(r => setTimeout(r, 250));
                  const error = document.getElementById('coordinate-search-error')?.innerText || '';
                  setVal('7.766, -72.225');
                  form.requestSubmit();
                  await new Promise(r => setTimeout(r, 1200));
                  const centro = window.__e2eApp.getMap().getCenter();
                  return {
                    error,
                    lng: centro.lng, lat: centro.lat,
                    zoom: window.__e2eApp.getMap().getZoom(),
                    marcador: document.querySelectorAll('.maplibregl-marker').length,
                  };
                }"""
            )
            if not busqueda.get("error"):
                fallos.append(f"El buscador no mostró error para texto inválido: {busqueda}")
            if abs(busqueda["lng"] - (-72.225)) > 0.002 or abs(busqueda["lat"] - 7.766) > 0.002:
                fallos.append(f"El buscador no centró el mapa en la coordenada: {busqueda}")
            else:
                notas.append(f"Buscador de coordenadas: centra el mapa en 7.766, -72.225 (zoom {busqueda['zoom']:.1f})")
            if int(busqueda.get("marcador") or 0) < 1:
                fallos.append(f"El buscador no dejó marcador visible: {busqueda}")

            # 3. Única herramienta flotante: selector de vista (sin Zoom/Mi ubicación).
            controles = pagina.evaluate(
                """() => ({
                  quick: !!document.getElementById('map-quick-controls'),
                  zoom: !!document.getElementById('btn-map-zoom-out'),
                  geolocate: !!document.getElementById('btn-map-geolocate'),
                  basemap: !!document.getElementById('btn-map-basemap'),
                  labels: document.getElementById('btn-map-basemap')?.innerText.trim() || '',
                  visibles: [...document.querySelectorAll('#map-container .map-quick-button')].map(b => b.innerText.trim()),
                })"""
            )
            if controles.get("quick") or controles.get("zoom") or controles.get("geolocate"):
                fallos.append(f"Siguen los controles flotantes manuales Zoom/Mi ubicación: {controles}")
            nav_nativo = pagina.evaluate(
                """() => {
                  const topRight = document.querySelector('.maplibregl-ctrl-top-right');
                  const botones = [...document.querySelectorAll('.maplibregl-ctrl-top-right button, .maplibregl-ctrl-group button')];
                  return {
                    zoom: !!document.querySelector('.maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out'),
                    compass: !!document.querySelector('.maplibregl-ctrl-compass'),
                    topRightChildren: topRight ? topRight.childElementCount : 0,
                    topRightButtons: botones.length,
                  };
                }"""
            )
            if nav_nativo.get("zoom") or nav_nativo.get("compass") or nav_nativo.get("topRightChildren") or nav_nativo.get("topRightButtons"):
                fallos.append(f"Sigue visible el panel blanco de zoom/brújula detrás de Capas: {nav_nativo}")
            else:
                notas.append("Sin panel blanco de zoom/brújula detrás del botón Capas")
            if not controles.get("basemap"):
                fallos.append(f"Falta el selector de vista React: {controles}")
            else:
                notas.append(f"Única herramienta flotante: selector de vista ({controles.get('labels')})")

            vistas = pagina.evaluate(
                """async () => {
                  const boton = document.getElementById('btn-map-basemap');
                  boton.click();
                  await new Promise(r => setTimeout(r, 150));
                  const menu = document.getElementById('map-basemap-menu');
                  const opciones = [...(menu?.querySelectorAll('[data-basemap]') || [])].map(b => b.innerText.trim());
                  const calle = menu?.querySelector('[data-basemap="street"]');
                  calle?.click();
                  await new Promise(r => setTimeout(r, 300));
                  const vis = (id) => {
                    const l = window.__e2eApp.getMap().getLayer(id);
                    return l ? window.__e2eApp.getMap().getLayoutProperty(id, 'visibility') || 'visible' : null;
                  };
                  return {
                    opciones,
                    calleVisible: vis('street-tiles'),
                    satVisible: vis('satellite-tiles'),
                    label: document.getElementById('btn-map-basemap')?.innerText.trim() || '',
                  };
                }"""
            )
            esperadas = ("Calles", "Satélite", "Terreno", "Híbrido")
            if not all(any(t in op for op in (vistas.get("opciones") or [])) for t in esperadas):
                fallos.append(f"El selector de vista no muestra las 4 opciones: {vistas}")
            if vistas.get("calleVisible") != "visible" or vistas.get("satVisible") != "none":
                fallos.append(f"Elegir Calles no cambió las capas base: {vistas}")
            else:
                notas.append("Vistas: Calles/Satélite/Terreno/Híbrido y cambio real de capa base")

            # 3b. Sin superposición: el selector queda libre con Capas desplegado
            # y con Capas plegado; se puede cambiar la vista en ambos estados.
            def _rects_sin_solape() -> dict:
                return pagina.evaluate(
                    """() => {
                      const r = (el) => {
                        if (!el) return null;
                        const b = el.getBoundingClientRect();
                        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height };
                      };
                      const btn = r(document.getElementById('btn-map-basemap'));
                      const panel = r(document.querySelector('[data-layers-island="true"]'));
                      const colapsado = r(document.querySelector('[data-layers-collapsed="true"] button'));
                      const solapa = (a, b) => {
                        if (!a || !b) return false;
                        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
                      };
                      return {
                        btn, panel, colapsado,
                        solapaPanel: solapa(btn, panel),
                        solapaColapsado: solapa(btn, colapsado),
                      };
                    }"""
                )

            rects = _rects_sin_solape()
            if not rects.get("panel") or rects.get("solapaPanel"):
                fallos.append(f"El selector de vista se superpone con el panel de Capas desplegado: {rects}")
            else:
                # Clic real (Playwright verifica que el botón recibe el evento).
                pagina.locator("#btn-map-basemap").click()
                pagina.wait_for_timeout(150)
                pagina.locator('#map-basemap-menu [data-basemap="terrain"]').click()
                pagina.wait_for_timeout(350)
                terreno = pagina.evaluate(
                    """() => {
                      const l = window.__e2eApp.getMap().getLayer('terrain-tiles');
                      return l ? (window.__e2eApp.getMap().getLayoutProperty('terrain-tiles', 'visibility') || 'visible') : null;
                    }"""
                )
                if terreno != "visible":
                    fallos.append(f"No se pudo cambiar la vista con Capas desplegado: terrain={terreno}")
                else:
                    notas.append("Capas desplegado: selector reubicado y cambiable (sin superposición)")

            # Plegar Capas y comprobar que tampoco tapa la pestaña flotante.
            pagina.locator('[data-action="layers-panel-collapse"]').click()
            pagina.wait_for_timeout(350)
            rects_col = _rects_sin_solape()
            if not rects_col.get("colapsado") or rects_col.get("solapaColapsado"):
                fallos.append(f"El selector de vista se superpone con la pestaña Capas plegada: {rects_col}")
            else:
                pagina.locator("#btn-map-basemap").click()
                pagina.wait_for_timeout(150)
                pagina.locator('#map-basemap-menu [data-basemap="satellite"]').click()
                pagina.wait_for_timeout(350)
                sat = pagina.evaluate(
                    """() => {
                      const l = window.__e2eApp.getMap().getLayer('satellite-tiles');
                      return l ? (window.__e2eApp.getMap().getLayoutProperty('satellite-tiles', 'visibility') || 'visible') : null;
                    }"""
                )
                if sat != "visible":
                    fallos.append(f"No se pudo cambiar la vista con Capas plegado: satellite={sat}")
                else:
                    notas.append("Capas plegado: selector libre de la pestaña Capas y cambiable")

            # Restaurar el panel desplegado para el resto de comprobaciones.
            pagina.locator('[data-action="layers-panel-expand"]').click()
            pagina.wait_for_timeout(350)
            if _rects_sin_solape().get("solapaPanel"):
                fallos.append("Al redesplegar Capas el selector volvió a quedar tapado")

            # 4. Rail y panel derecho React; #folders-panel ya no tiene markup legacy.
            estado = pagina.evaluate(
                """() => {
                  const panel = document.getElementById('folders-panel');
                  const isla = document.querySelector('[data-layers-island="true"]');
                  const tree = document.querySelector('[data-layers-tree="true"]');
                  const rail = [...document.querySelectorAll('#sidebar-navy .oz-rail-item')];
                  const dockBtns = document.querySelectorAll('#map-tools-dock [data-dock-item]').length;
                  return {
                    panelHijos: panel ? panel.children.length : -1,
                    panelTexto: (panel?.innerText || '').trim(),
                    panelHost: !!panel && panel.classList.contains('layers-island-host'),
                    islaVisible: !!isla && getComputedStyle(isla).display !== 'none',
                    tree: !!tree,
                    railCount: rail.length,
                    railReact: rail.filter(i => i.closest('#left-rail-types-mount')).length,
                    dockBtns,
                    carpetasContrato: ['loadCarpetas','getPayload','updateMapFilter','togglePanel'].every(k => typeof window.__e2eApp.carpetas?.[k] === 'function'),
                    islaApi: ['open','close','toggle','loadCarpetas','getPayload','applyMapFilter'].every(k => typeof window.__e2eApp.carpetas?.[k] === 'function'),
                    legacyFoldersHtml: !!document.getElementById('folders-tree') || !!document.getElementById('folder-form') || !!document.getElementById('btn-new-folder'),
                  };
                }"""
            )
            if estado.get("legacyFoldersHtml"):
                fallos.append(f"Sigue el markup legacy del panel de capas: {estado}")
            if estado.get("panelHijos") != 0 or estado.get("panelTexto"):
                fallos.append(f"#folders-panel debe ser marcador vacío: {estado}")
            if not estado.get("islaVisible") or not estado.get("tree"):
                fallos.append(f"El panel React de capas no está visible/con árbol: {estado}")
            if estado.get("railCount", 0) < 8 or estado.get("railReact") != estado.get("railCount"):
                fallos.append(f"El rail no está renderizado íntegramente por islas React: {estado}")
            if estado.get("dockBtns") != 3:
                fallos.append(f"MapToolsDock debe tener 3 botones: {estado}")
            if not estado.get("carpetasContrato") or not estado.get("islaApi"):
                fallos.append(f"Faltan contratos del puente/isla de capas: {estado}")
            else:
                notas.append(
                    f"Rail React ({estado['railCount']} accesos) y panel derecho LayersIsland sin markup legacy"
                )

            pagina.screenshot(path=str(salida / "topbar_busqueda_capas.jpg"), type="jpeg", quality=88)
        except Exception as exc:
            fallos.append(f"Error ejecutando el E2E: {exc}")
        finally:
            if pageerrors:
                fallos.extend(f"pageerror: {t[:200]}" for t in pageerrors[:3])
            navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: topbar mínima, buscador de coordenadas, vista de mapa y rails React.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
