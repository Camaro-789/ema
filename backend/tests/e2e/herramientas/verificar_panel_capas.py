"""E2E del panel derecho de capas/carpetas (isla React tipo Google Earth).

Comprueba en el navegador real:
- El panel visible usa la isla React y conserva el contrato #folders-panel.
- Las carpetas se pliegan/despliegan aunque el candado esté cerrado.
- El filtro muestra TODOS los tipos del catálogo "Tipos de objetos" (12).
- El botón de cabecera pliega/despliega todo el panel derecho y sincroniza el rail.
"""
from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

from playwright.sync_api import sync_playwright

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ETIQUETAS_CATALOGO = (
    "Postes",
    "Cajas NAP",
    "Mangas de Empalme",
    "Armario",
    "Cables de Fibra",
    "Ductos / Canalización",
    "Luminarias",
    "ODF",
    "OLT",
    "Switches",
    "Splitters",
    "Fusión",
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
    pagina.wait_for_timeout(2000)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8077/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/panel_capas")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []
    creadas: list[int] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()
        pageerrors: list[str] = []
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))

        _login(pagina, args.url, args.username, args.password)
        try:
            pagina.wait_for_selector('[data-layers-island="true"]', timeout=15000)
            pagina.wait_for_function("() => !!window.__e2eApp.carpetas", timeout=15000)
            pagina.wait_for_timeout(400)

            visible = pagina.evaluate(
                """() => {
                  const panel = document.getElementById('folders-panel');
                  const isla = document.querySelector('[data-layers-island="true"]');
                  if (!panel || !isla) return false;
                  const st = getComputedStyle(panel);
                  return !panel.classList.contains('hidden') && st.display !== 'none' &&
                    getComputedStyle(isla).display !== 'none';
                }"""
            )
            if not visible:
                fallos.append("El panel React no arrancó visible o el proxy #folders-panel quedó oculto")
            else:
                notas.append("Panel React visible y #folders-panel sincronizado como proxy")

            sufijo = uuid.uuid4().hex[:6]
            ids = pagina.evaluate(
                """async (sufijo) => {
                  const pid = Number(window.__e2eApp.project.getId());
                  const post = async (body) => {
                    const res = await fetch('/api/carpetas', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ proyecto_id: pid, ...body }),
                    });
                    if (!res.ok) throw new Error('POST carpeta: ' + res.status);
                    return res.json();
                  };
                  const padre = await post({ nombre: 'E2E Panel ' + sufijo });
                  const hija = await post({ nombre: 'E2E Hija ' + sufijo, carpeta_padre_id: padre.id });
                  const otra = await post({ nombre: 'E2E Otra ' + sufijo });
                  await window.__e2eApp.carpetas.loadCarpetas();
                  return { padre: padre.id, hija: hija.id, otra: otra.id };
                }""",
                sufijo,
            )
            creadas.extend([ids["padre"], ids["hija"], ids["otra"]])
            pagina.wait_for_timeout(500)

            fila_padre = pagina.locator(f'[data-folder-id="{ids["padre"]}"]')
            fila_hija = pagina.locator(f'[data-folder-id="{ids["hija"]}"]')
            if fila_padre.count() != 1 or fila_hija.count() != 1:
                fallos.append(f"No se renderizaron las carpetas creadas: padre={fila_padre.count()} hija={fila_hija.count()}")
            else:
                # Plegar/desplegar sin abrir el candado (el candado arranca cerrado).
                bloqueada = pagina.evaluate(
                    """() => {
                      const btn = document.querySelector('[data-layers-island="true"] button[aria-label*="candado"]');
                      return !!btn && (btn.getAttribute('aria-label') || '').includes('Abrir candado');
                    }"""
                )
                fila_padre.locator('[data-action="folder-toggle"]').click()
                pagina.wait_for_timeout(150)
                if fila_hija.count() != 0:
                    fallos.append("La subcarpeta siguió visible tras plegar la carpeta padre")
                fila_padre.locator('[data-action="folder-toggle"]').click()
                pagina.wait_for_timeout(150)
                if fila_hija.count() != 1:
                    fallos.append("La subcarpeta no reapareció tras desplegar la carpeta padre")
                if not bloqueada:
                    fallos.append("El candado no se mantuvo cerrado durante el plegado/desplegado")
                else:
                    notas.append("Carpetas se pliegan/despliegan con el candado cerrado")

            # Arrastrar una carpeta hermana (otra) antes de padre, sin abrir candado.
            orden_raiz = pagina.evaluate(
                """async ({ sourceId, targetId }) => {
                  const tree = document.querySelector('[data-layers-tree="true"]');
                  const source = tree?.querySelector(`[data-folder-id="${sourceId}"]`);
                  const target = tree?.querySelector(`[data-folder-id="${targetId}"]`);
                  if (!source || !target) return null;
                  const rect = target.getBoundingClientRect();
                  const dt = new DataTransfer();
                  source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
                  target.dispatchEvent(new DragEvent('dragover', {
                    bubbles: true, cancelable: true, dataTransfer: dt,
                    clientX: rect.left + 24, clientY: rect.top + 2,
                  }));
                  await new Promise(resolve => setTimeout(resolve, 80));
                  target.dispatchEvent(new DragEvent('drop', {
                    bubbles: true, cancelable: true, dataTransfer: dt,
                    clientX: rect.left + 24, clientY: rect.top + 2,
                  }));
                  source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
                  await new Promise(resolve => setTimeout(resolve, 700));
                  const res = await fetch(`/api/carpetas?proyecto_id=${window.__e2eApp.project.getId()}`);
                  return (await res.json()).map(carpeta => carpeta.id);
                }""",
                {"sourceId": ids["otra"], "targetId": ids["padre"]},
            )
            if not orden_raiz or orden_raiz.index(ids["otra"]) > orden_raiz.index(ids["padre"]):
                fallos.append(f"No se reordenaron carpetas por drag & drop: {orden_raiz}")
            else:
                notas.append("Drag & drop reordena carpetas hermanas sin abrir candado")

            # Arrastrar un elemento sin carpeta hacia una carpeta.
            movido = pagina.evaluate(
                """async (folderId) => {
                  const payload = window.__e2eApp.carpetas.getPayload();
                  const elem = (payload.sinAsignar || [])[0];
                  if (!elem) return { omitido: true };
                  const key = `${elem.elemento_tipo}:${elem.elemento_id}`;
                  const tree = document.querySelector('[data-layers-tree="true"]');
                  const source = tree?.querySelector(`[data-element-key="${CSS.escape(key)}"]`);
                  const target = tree?.querySelector(`[data-folder-id="${folderId}"]`);
                  if (!source || !target) return { error: 'no se encontraron filas para arrastrar' };
                  const rect = target.getBoundingClientRect();
                  const dt = new DataTransfer();
                  source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
                  target.dispatchEvent(new DragEvent('dragover', {
                    bubbles: true, cancelable: true, dataTransfer: dt,
                    clientX: rect.left + 24, clientY: rect.top + rect.height / 2,
                  }));
                  await new Promise(resolve => setTimeout(resolve, 80));
                  target.dispatchEvent(new DragEvent('drop', {
                    bubbles: true, cancelable: true, dataTransfer: dt,
                    clientX: rect.left + 24, clientY: rect.top + rect.height / 2,
                  }));
                  source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
                  await new Promise(resolve => setTimeout(resolve, 700));
                  const res = await fetch(`/api/carpetas?proyecto_id=${window.__e2eApp.project.getId()}`);
                  const carpetas = await res.json();
                  const buscar = (lista) => {
                    for (const carpeta of lista) {
                      if (carpeta.id === folderId) return carpeta;
                      const hija = buscar(carpeta.subcarpetas || []);
                      if (hija) return hija;
                    }
                    return null;
                  };
                  const carpeta = buscar(carpetas);
                  return {
                    elementoId: elem.elemento_id,
                    enCarpeta: !!carpeta?.elementos?.some(item => item.elemento_id === elem.elemento_id),
                  };
                }""",
                ids["otra"],
            )
            if not movido or (not movido.get("omitido") and not movido.get("enCarpeta")):
                fallos.append(f"No se movió un elemento a la carpeta por drag & drop: {movido}")
            elif movido.get("enCarpeta"):
                notas.append("Drag & drop mueve elementos a una carpeta")
            else:
                notas.append("Sin elementos sin carpeta en el proyecto para probar arrastre")

            # Filtro: todos los tipos del catálogo, aunque el proyecto no tenga de todos.
            pagina.locator('[data-action="layers-filter-open"]').click()
            pagina.wait_for_selector('[data-layers-filter-menu="true"]', timeout=5000)
            opciones = pagina.locator('[data-category-option]')
            cantidad = opciones.count()
            if cantidad < len(ETIQUETAS_CATALOGO):
                fallos.append(f"El filtro mostró {cantidad} tipos; se esperaban al menos {len(ETIQUETAS_CATALOGO)} del catálogo")
            texto_menu = pagina.locator('[data-layers-filter-menu="true"]').inner_text()
            faltan = [etiqueta for etiqueta in ETIQUETAS_CATALOGO if etiqueta not in texto_menu]
            if faltan:
                fallos.append(f"Faltan tipos del catálogo en el filtro: {faltan}")
            else:
                notas.append(f"Filtro muestra catálogo completo ({cantidad} opciones)")
            pagina.locator('[data-action="layers-filter-open"]').click()
            pagina.wait_for_timeout(100)

            # Botón de cabecera: plegar/desplegar todo el panel + estado del rail.
            pagina.locator('[data-action="layers-panel-collapse"]').click()
            pagina.wait_for_selector('[data-layers-collapsed="true"]', timeout=5000)
            pagina.wait_for_timeout(200)
            oculto = pagina.evaluate(
                "() => document.getElementById('folders-panel').classList.contains('hidden')"
            )
            activo_rail = pagina.evaluate(
                "() => !!document.querySelector('#sidebar-navy [data-rail=\"capas\"]')?.classList.contains('active')"
            )
            if not oculto or activo_rail:
                fallos.append(f"Al plegar no se ocultó/sincronizó el panel: oculto={oculto} railActivo={activo_rail}")
            pagina.locator('[data-action="layers-panel-expand"]').click()
            pagina.wait_for_selector('[data-layers-island="true"]', timeout=5000)
            pagina.wait_for_timeout(200)
            visible_otra_vez = pagina.evaluate(
                "() => !document.getElementById('folders-panel').classList.contains('hidden')"
            )
            activo_rail = pagina.evaluate(
                "() => !!document.querySelector('#sidebar-navy [data-rail=\"capas\"]')?.classList.contains('active')"
            )
            if not visible_otra_vez or not activo_rail:
                fallos.append(f"Al desplegar no se restauró el panel/rail: visible={visible_otra_vez} railActivo={activo_rail}")
            else:
                notas.append("Botón de cabecera pliega/despliega el panel y sincroniza el rail")

            pagina.screenshot(path=str(salida / "panel_capas.jpg"), type="jpeg", quality=88)
        finally:
            try:
                if creadas:
                    pagina.evaluate(
                        """async (ids) => {
                          for (const id of ids) {
                            await fetch(`/api/carpetas/${id}`, { method: 'DELETE' });
                          }
                          if (window.__e2eApp.carpetas?.loadCarpetas) await window.__e2eApp.carpetas.loadCarpetas();
                        }""",
                        list(reversed(creadas)),
                    )
            except Exception:
                pass
            if pageerrors:
                fallos.extend(f"pageerror: error JS en el panel: {t[:200]}" for t in pageerrors[:3])
            navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: panel de capas/carpetas (plegar, filtro de catálogo, panel completo).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
