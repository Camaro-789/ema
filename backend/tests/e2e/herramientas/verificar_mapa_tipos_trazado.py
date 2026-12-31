"""E2E de formas del mapa, cambio de tipo con renumeración, pulso azul de
trazado y diálogo OTDR del armario visible sobre el papel dinámico.

Requiere una copia sintética de la BD; crea y elimina sus datos temporales.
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
    pagina.wait_for_timeout(3000)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8085/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default=r"C:\Users\Emanuelito\AppData\Local\Temp\opencode\mapa_formas")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []
    sufijo = uuid.uuid4().hex[:5]

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()
        consola: list[str] = []
        pageerrors: list[str] = []
        pagina.on(
            "console",
            lambda m: consola.append(m.text)
            if m.type == "error" and "failed to load resource" not in m.text.lower()
            else None,
        )
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))
        _login(pagina, args.url, args.username, args.password)
        consola.clear()
        pageerrors.clear()

        # 1. Capas del mapa: cajas/mangas círculo, armario icono, postes cuadrado.
        capas = pagina.evaluate(
            """() => {
              const m = window.__e2eApp.getMap();
              const capa = (id) => m.getStyle().layers.find(l => l.id === id) || null;
              const cajas = capa('ftth-cajas-mangas-layer');
              const cajasLabels = capa('ftth-cajas-mangas-labels-layer');
              const labels = capa('ftth-labels-layer');
              const postes = capa('ftth-postes-layer');
              const filtroCajas = JSON.stringify(cajas && cajas.filter);
              const filtroLabels = JSON.stringify(labels && labels.filter);
              return {
                cajasTipo: cajas && cajas.type,
                cajasRadio: cajas && cajas.paint && cajas.paint['circle-radius'],
                cajasFiltro: filtroCajas,
                cajasLabels: !!(cajasLabels && cajasLabels.type === 'symbol'),
                labelsFiltro: filtroLabels,
                postesIcono: postes && postes.layout && postes.layout['icon-image'],
                postesTam: postes && postes.layout && postes.layout['icon-size'],
                postesAnchor: postes && postes.layout && postes.layout['icon-anchor'],
                postesOffset: postes && postes.layout && postes.layout['icon-offset'],
                imagenPoste: m.hasImage('ftth-shape-square'),
              };
            }"""
        )
        if capas.get("cajasTipo") != "circle" or float(capas.get("cajasRadio") or 0) < 8.3:
            fallos.append(f"Cajas/mangas no son círculo nativo de radio ~8.4: {capas}")
        for alias in ("cajanap", "cto", "manga", "mangas"):
            if alias not in str(capas.get("cajasFiltro")):
                fallos.append(f"La capa de cajas no incluye {alias}: {capas.get('cajasFiltro')}")
        if not capas.get("cajasLabels"):
            fallos.append("Falta la capa de etiquetas de cajas/mangas")
        for alias in ("cajanap", "manga"):
            if alias in str(capas.get("labelsFiltro")):
                fallos.append(f"La capa de iconos SVG todavía incluye {alias}: {capas.get('labelsFiltro')}")
        if capas.get("postesIcono") != "ftth-shape-square" or not capas.get("imagenPoste"):
            fallos.append(f"Postes sin icono SDF ftth-shape-square: {capas}")
        if abs(float(capas.get("postesTam") or 0) - 0.75) > 0.01:
            fallos.append(f"Tamaño de poste inesperado: {capas.get('postesTam')}")
        if capas.get("postesAnchor") != "center" or capas.get("postesOffset") != [0, 0]:
            fallos.append(f"Postes perdieron anclaje centrado: {capas}")

        # Centrar en la zona de cajas/postes para captura
        centro = pagina.evaluate(
            "() => { const f = window.__e2eApp.mapa.obtenerFeature(5); return f ? f.geometry.coordinates : [-72.2202, 7.7702]; }"
        )
        pagina.evaluate("(c) => window.__e2eApp.getMap().jumpTo({center: c, zoom: 19})", centro)
        pagina.wait_for_timeout(900)
        pagina.screenshot(path=str(salida / "01_mapa_formas.jpg"), type="jpeg", quality=86)
        notas.append("Capas: cajas/mangas círculo 8.4 sin SVG, armario con icono, postes SDF 0.75 centrados")

        # 2. Cambio de plantilla en Propiedades (misma rama) → renumeración.
        datos_tipo = pagina.evaluate(
            """async (suf) => {
              const tipos = await (await fetch('/api/tipos/poste?proyecto_id=1')).json();
              const oldT = tipos[0];
              const nr = await fetch('/api/tipos/', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({proyecto_id:1, categoria:'poste', nombre_id:'Poste E2E ' + suf,
                  color_mapa:'#e11d48', propiedades:{material:'Metal', altura_m:12}}),
              });
              const nt = await nr.json();
              const er = await fetch('/api/elementos/', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({proyecto_id:1, tipo_id:oldT.id, categoria:'poste',
                  lat:7.7718, lon:-72.2218, propiedades_instancia:{}}),
              });
              const el = await er.json();
              return {oldNombre: oldT.nombre_id, nuevo: nt, elId: el.properties.id,
                numeroInicial: el.properties.numero, nombreInicial: el.properties.tipo_nombre};
            }""",
            sufijo,
        )
        tipo_nuevo = datos_tipo["nuevo"]
        eid = datos_tipo["elId"]
        try:
            pagina.evaluate("async () => { await window.__e2eApp.mapa.cargarTodosElementos(); }")
            pagina.wait_for_timeout(900)
            pagina.evaluate(
                "(id) => window.__e2eApp.mapa.showPropertiesModalById(id)", eid
            )
            pagina.wait_for_selector(".window-shell-header", timeout=8000)
            pagina.wait_for_timeout(650)
            trigger = pagina.locator('button[role="combobox"]').filter(
                has_text=datos_tipo["oldNombre"]
            ).first
            if not trigger.count():
                fallos.append("No se encontró el selector de Plantilla/Tipo en Propiedades")
            else:
                trigger.click()
                pagina.wait_for_timeout(250)
                pagina.get_by_role("option", name=tipo_nuevo["nombre_id"]).click()
                pagina.wait_for_timeout(200)
                pagina.get_by_role("button", name="Guardar Cambios").click()
                pagina.wait_for_function(
                    "() => (document.querySelector('#shadcn-islands-root')?.innerText || '').includes('Tipo cambiado')",
                    timeout=8000,
                )
                pagina.wait_for_timeout(900)
                despues = pagina.evaluate(
                    "async (id) => (await (await fetch('/api/elementos/' + id)).json()).properties",
                    eid,
                )
                if despues.get("tipo_id") != tipo_nuevo["id"]:
                    fallos.append(f"El tipo no cambió en backend: {despues.get('tipo_id')} != {tipo_nuevo['id']}")
                if despues.get("tipo_nombre") != tipo_nuevo["nombre_id"]:
                    fallos.append(f"tipo_nombre no se actualizó: {despues.get('tipo_nombre')}")
                if despues.get("numero") != 1:
                    fallos.append(f"El número no se renumeró a la secuencia del nuevo tipo (#1): {despues.get('numero')}")
                nombre = (despues.get("propiedades_instancia") or {}).get("nombre")
                esperado = f"{tipo_nuevo['nombre_id']} #1"
                if nombre != esperado:
                    fallos.append(f"Nombre automático no cambió a '{esperado}': {nombre}")
                texto_modal = pagina.evaluate(
                    "() => document.querySelector('#shadcn-islands-root')?.innerText || ''"
                )
                if tipo_nuevo["nombre_id"] not in texto_modal or "#1" not in texto_modal:
                    fallos.append("El modal no reflejó el nuevo tipo/número tras guardar")
                # El mapa recarga la feature con nuevo tipo/número.
                mapa_feat = pagina.evaluate(
                    "async (id) => { await window.__e2eApp.mapa.cargarTodosElementos(); const f = window.__e2eApp.mapa.obtenerFeature(id); return f ? f.properties : null; }",
                    eid,
                )
                if not mapa_feat or mapa_feat.get("tipo_id") != tipo_nuevo["id"] or mapa_feat.get("numero") != 1:
                    fallos.append(f"El mapa no recibió el cambio de tipo/número: {mapa_feat}")
                notas.append(
                    f"Tipo cambiado en UI: {datos_tipo['oldNombre']} #{datos_tipo['numeroInicial']} → "
                    f"{tipo_nuevo['nombre_id']} #1"
                )
            pagina.evaluate("() => window.__e2eApp.ui?.closeElementProperties?.()")
            pagina.wait_for_timeout(250)
        finally:
            pagina.evaluate(
                "async ([eid, tid]) => { await fetch('/api/elementos/' + eid, {method:'DELETE'}); await fetch('/api/tipos/' + tid, {method:'DELETE'}); }",
                [eid, tipo_nuevo["id"]],
            )

        # 3. Pulso azul doble al seleccionar un poste en trazado de cable.
        tipo_cable = pagina.evaluate(
            "async () => (await (await fetch('/api/tipos/cables?proyecto_id=1')).json())[0].id"
        )
        coord_poste = pagina.evaluate(
            "() => { const f = window.__e2eApp.mapa.obtenerFeature(1); return f ? f.geometry.coordinates : null; }"
        )
        if not coord_poste:
            fallos.append("No se encontró el poste 1 para probar el pulso de trazado")
        else:
            pagina.evaluate("(c) => window.__e2eApp.getMap().jumpTo({center: c, zoom: 18.5})", coord_poste)
            pagina.wait_for_timeout(800)
            pagina.evaluate(
                "(tid) => window.__e2eApp.mapa.activarModoColocacion('cables', tid, 'Cable E2E', '#0284c7')",
                tipo_cable,
            )
            punto = pagina.evaluate(
                """(c) => {
                  const p = window.__e2eApp.getMap().project(c);
                  const r = document.getElementById('map').getBoundingClientRect();
                  return {x: p.x + r.left, y: p.y + r.top};
                }""",
                coord_poste,
            )
            pagina.mouse.click(punto["x"], punto["y"])
            pagina.wait_for_timeout(60)
            muestras = pagina.evaluate(
                """async () => {
                  const m = window.__e2eApp.getMap(); const out = [];
                  for (let i = 0; i < 6; i++) {
                    const src = m.getSource('ftth-trazado-pulso-source');
                    const feats = (src && src._data && src._data.features) || [];
                    out.push({
                      n: feats.length,
                      radios: feats.map(f => f.properties.radio),
                      latidos: feats.map(f => f.properties.latido),
                    });
                    await new Promise(r => setTimeout(r, 130));
                  }
                  return {muestras: out, capa: !!m.getLayer('ftth-trazado-pulso-layer')};
                }"""
            )
            if not muestras.get("capa"):
                fallos.append("No se creó la capa de pulso azul del trazado")
            max_n = max((m.get("n") or 0) for m in muestras.get("muestras") or [])
            latidos = {l for m in muestras.get("muestras") or [] for l in (m.get("latidos") or [])}
            if max_n < 2 or latidos != {0, 1}:
                fallos.append(f"El pulso de trazado no mostró doble latido azul: {muestras.get('muestras')}")
            pagina.screenshot(path=str(salida / "02_pulso_trazado.jpg"), type="jpeg", quality=86)
            pagina.evaluate("() => window.__e2eApp.mapa.desactivarModoColocacion()")
            pagina.wait_for_timeout(180)
            limpio = pagina.evaluate(
                """() => {
                  const m = window.__e2eApp.getMap();
                  const src = m.getSource('ftth-trazado-pulso-source');
                  return {
                    n: ((src && src._data && src._data.features) || []).length,
                    vis: m.getLayer('ftth-trazado-pulso-layer')
                      ? (m.getLayoutProperty('ftth-trazado-pulso-layer', 'visibility') || 'visible')
                      : 'no-layer',
                  };
                }"""
            )
            if limpio.get("n") != 0 or limpio.get("vis") not in ("none", "no-layer"):
                fallos.append(f"El pulso azul no se limpió al salir del trazado: {limpio}")
            notas.append(f"Pulso azul doble en poste al trazar cable OK (máx. {max_n} ondas simultáneas)")

        # 3b. Clic en un poste de la "Ruta de fibra" (Propiedades de Fibra):
        #     debe centrar el mapa sin quedar tapado por el panel y pulsar azul.
        cable_ruta_id = None
        try:
            cable_ruta_id = pagina.evaluate(
                """async () => {
                  const ts = await (await fetch('/api/tipos/cables?proyecto_id=1')).json();
                  const f1 = window.__e2eApp.mapa.obtenerFeature(1);
                  const f2 = window.__e2eApp.mapa.obtenerFeature(2);
                  const coords = [f1.geometry.coordinates, f2.geometry.coordinates];
                  const r = await fetch('/api/elementos/', {
                    method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({
                      proyecto_id: 1, tipo_id: ts[0].id, categoria: 'cables',
                      coords_json: coords,
                      propiedades_instancia: {
                        nombre: 'CABLE RUTA PULSO E2E',
                        postes_intermedios: [1, 2],
                        trazado_ruta: [{poste: 1}, {poste: 2}],
                        extremo_A_id: 1, extremo_B_id: 2,
                      },
                    }),
                  });
                  const d = await r.json();
                  return (d.properties && d.properties.id) || null;
                }"""
            )
            if not cable_ruta_id:
                fallos.append("No se pudo crear el cable temporal para la ruta de fibra")
            else:
                pagina.evaluate("async () => { await window.__e2eApp.mapa.cargarTodosElementos(); }")
                pagina.wait_for_timeout(700)
                pagina.evaluate(
                    "(id) => window.__e2eApp.ui.openFiberInspector(id)", cable_ruta_id
                )
                pagina.wait_for_selector('[data-shell="panel"]', timeout=8000)
                pagina.wait_for_selector('[data-route-node-id]', timeout=10000)
                pagina.wait_for_timeout(400)
                nodos = pagina.evaluate(
                    """() => [...document.querySelectorAll('[data-route-node-id]')].map(n => ({
                      id: Number(n.dataset.routeNodeId), texto: (n.innerText || '').slice(0, 80),
                    }))"""
                )
                if not any(n.get("id") == 1 for n in nodos):
                    fallos.append(f"La ruta de fibra no listó el poste 1: {nodos}")
                else:
                    pagina.locator('[data-route-node-id="1"]').click()
                    pagina.wait_for_timeout(80)
                    muestras_ruta = pagina.evaluate(
                        """async () => {
                          const m = window.__e2eApp.getMap(); const out = [];
                          for (let i = 0; i < 6; i++) {
                            const src = m.getSource('ftth-trazado-pulso-source');
                            const feats = (src && src._data && src._data.features) || [];
                            out.push({
                              n: feats.length,
                              latidos: feats.map(f => f.properties.latido),
                              radios: feats.map(f => f.properties.radio),
                            });
                            await new Promise(r => setTimeout(r, 140));
                          }
                          return out;
                        }"""
                    )
                    max_n_ruta = max((m.get("n") or 0) for m in muestras_ruta or [])
                    latidos_ruta = {
                        l for m in muestras_ruta or [] for l in (m.get("latidos") or [])
                    }
                    if max_n_ruta < 2 or latidos_ruta != {0, 1}:
                        fallos.append(
                            f"El clic en poste de la ruta no mostró pulso azul doble: {muestras_ruta}"
                        )
                    pagina.wait_for_timeout(850)  # termina el easeTo de centrado
                    geo = pagina.evaluate(
                        """() => {
                          const panel = document.querySelector('[data-shell="panel"]');
                          const canvas = window.__e2eApp.getMap().getCanvas().getBoundingClientRect();
                          const f = window.__e2eApp.mapa.obtenerFeature(1);
                          const p = window.__e2eApp.getMap().project(f.geometry.coordinates);
                          const r = panel ? panel.getBoundingClientRect() : null;
                          return {
                            x: canvas.left + p.x, y: canvas.top + p.y,
                            panelLeft: r ? r.left : null,
                            canvasLeft: canvas.left, canvasRight: canvas.right,
                          };
                        }"""
                    )
                    if geo.get("panelLeft") is not None and geo["x"] > geo["panelLeft"] - 10:
                        fallos.append(f"El poste quedó tapado por el panel derecho tras centrar: {geo}")
                    if not (geo.get("canvasLeft", 0) <= geo["x"] <= geo.get("canvasRight", 0)):
                        fallos.append(f"El poste quedó fuera del área visible del mapa: {geo}")
                    notas.append(
                        f"Ruta de fibra: clic en poste {nodos[0]} → pulso azul doble y centrado visible OK"
                    )
                pagina.evaluate("() => window.__e2eApp.ui.closeFiberInspector()")
                pagina.wait_for_timeout(250)
        except Exception as exc:
            fallos.append(f"Ruta de fibra (pulso/centrado): {exc}")
        finally:
            try:
                pagina.evaluate("() => window.__e2eApp.ui?.closeFiberInspector?.()")
            except Exception:
                pass
            if cable_ruta_id:
                try:
                    pagina.evaluate(
                        "(id) => fetch('/api/elementos/' + id, {method:'DELETE'})", cable_ruta_id
                    )
                except Exception:
                    pass

        # 4. OTDR del armario: el diálogo debe verse ENCIMA del papel dinámico.
        cable_id = None
        try:
            cable_id = pagina.evaluate(
                """async () => {
                  const ts = await (await fetch('/api/tipos/cables?proyecto_id=1')).json();
                  const r = await fetch('/api/elementos/', {
                    method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({
                      proyecto_id: 1, tipo_id: ts[0].id, categoria: 'cables',
                      coords_json: [[-72.2201, 7.7701], [-72.2209, 7.7709]],
                      propiedades_instancia: {
                        nombre: 'CABLE OTDR ARMARIO E2E', extremo_A_id: 3, extremo_B_id: 3,
                        postes_intermedios: [1], hilos: 12,
                      },
                    }),
                  });
                  const d = await r.json();
                  return (d.properties && d.properties.id) || null;
                }"""
            )
            pagina.evaluate("async () => { await window.__e2eApp.mapa.cargarTodosElementos(); }")
            pagina.wait_for_timeout(900)
            pagina.evaluate("() => window.__e2eApp.pop.abrir(3, {categoria: 'armario'})")
            pagina.wait_for_selector(".pop-modal-v25-native", timeout=12000)
            pagina.wait_for_timeout(1800)
            if not pagina.locator("#popOtdrL").count():
                fallos.append("El armario nativo no mostró el botón OTDR izquierdo (#popOtdrL)")
            else:
                pagina.locator("#popOtdrL").click()
                pagina.wait_for_selector('#shadcn-portal-root [role="dialog"]', timeout=6000)
                pagina.wait_for_timeout(300)
                info = pagina.evaluate(
                    """() => {
                      const ds = document.querySelectorAll('#shadcn-portal-root [role="dialog"]');
                      const d = ds[ds.length - 1];
                      if (!d) return { visible: false };
                      const m = document.querySelector('.pop-modal-v25-native');
                      const r = d.getBoundingClientRect();
                      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                      return {
                        zDialog: Number(getComputedStyle(d).zIndex),
                        zArmario: m ? Number(getComputedStyle(m).zIndex) : null,
                        topDentro: !!(top && top.closest('[role="dialog"]')),
                        visible: getComputedStyle(d).display !== 'none',
                      };
                    }"""
                )
                if not info.get("visible") or not info.get("topDentro"):
                    fallos.append(f"El diálogo OTDR no está visible sobre el armario: {info}")
                if not (info.get("zDialog") or 0) > (info.get("zArmario") or 0):
                    fallos.append(f"z-index OTDR insuficiente frente al armario: {info}")
                # Debe poder escribirse el metraje sin cerrar el papel dinámico.
                # El selector de cable es un Select shadcn (Radix), no un <select> nativo.
                dlg = pagina.locator('#shadcn-portal-root [role="dialog"]').last
                dlg.get_by_role("combobox").click()
                opciones = pagina.get_by_role("option")
                objetivo = opciones.filter(has_text="CABLE OTDR ARMARIO E2E")
                if not objetivo.count():
                    objetivo = opciones.filter(has_text=f"#{cable_id}")
                if objetivo.count():
                    objetivo.first.click()
                else:
                    # El cable recién creado se agrega al final de la lista del motor.
                    opciones.last.click()
                pagina.wait_for_timeout(200)
                dlg.locator('input[type="number"]').fill("20")
                pagina.wait_for_timeout(350)
                prev = dlg.inner_text()
                if "20.0 m" not in prev:
                    diag = {
                        "prev": prev[-400:],
                        "trigger": dlg.get_by_role("combobox").inner_text(),
                        "input": dlg.locator('input[type="number"]').input_value(),
                    }
                    fallos.append(f"La previsualización OTDR del armario no calculó 20 m: {diag}")
                pagina.screenshot(path=str(salida / "03_otdr_armario_encima.jpg"), type="jpeg", quality=86)
                dlg.get_by_role("button", name="Localizar en Mapa").click()
                pagina.wait_for_selector('[data-shell="otdr-window"]', timeout=8000)
                pagina.wait_for_timeout(500)
                if "POSIBLE FALLA" not in pagina.locator('[data-shell="otdr-window"]').first.inner_text().upper():
                    fallos.append("OTDR del armario no abrió la ventana de resultado en el mapa")
                pagina.get_by_role("button", name="Desactivar OTDR / Limpiar Marca").click()
                pagina.wait_for_timeout(300)
                notas.append("OTDR del armario: diálogo visible sobre papel dinámico, captura de metros y resultado en mapa OK")
        except Exception as exc:
            fallos.append(f"OTDR armario: {exc}")
        finally:
            try:
                pagina.keyboard.press("Escape")
                pagina.evaluate("() => { if (window.cerrarArmarioNativo) window.cerrarArmarioNativo(); }")
            except Exception:
                pass
            if cable_id:
                try:
                    pagina.evaluate("(id) => fetch('/api/elementos/' + id, {method:'DELETE'})", cable_id)
                except Exception:
                    pass

        if consola:
            fallos.extend(f"console.error: {t[:200]}" for t in consola[:5])
        if pageerrors:
            fallos.extend(f"pageerror: {t[:200]}" for t in pageerrors[:5])
        navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: formas de mapa, cambio de tipo/renumeración, pulso azul de trazado y OTDR del armario.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
