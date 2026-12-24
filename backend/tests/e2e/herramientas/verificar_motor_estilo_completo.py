"""E2E de todos los emergentes migrados al motor visual (Window/Panel/Modal/Popup).

Cubre: propiedades de poste, popup de propiedades, menú contextual, menú de poste
en trazado, armario, splitter (+submodales), extremos de cable, reserva, slot,
señal, línea, OTDR, proyecto, contraseña y trazas.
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
    pagina.wait_for_timeout(3000)


def _shot(pagina, salida: Path, nombre: str) -> None:
    pagina.screenshot(path=str(salida / nombre), type="jpeg", quality=85)


def _cerrar_dialogos(pagina) -> None:
    for _ in range(4):
        if pagina.locator('[role="dialog"]').count() == 0:
            break
        pagina.keyboard.press("Escape")
        pagina.wait_for_timeout(150)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8073/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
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

        # 1. Propiedades de poste (delegación legacy -> ElementPropertiesIsland)
        try:
            pagina.evaluate("window.__e2eApp.mapa.showPropertiesModalById(1)")
            pagina.wait_for_selector(".window-shell-header", timeout=10000)
            pagina.wait_for_timeout(700)
            header = pagina.locator(".window-shell-header").first.inner_text()
            if "POSTE" not in header.upper():
                fallos.append(f"Propiedades de poste no abrió el poste: {header[:80]}")
            _shot(pagina, salida, "06_poste_propiedades.jpg")
            pagina.evaluate("window.__e2eApp.ui.closeElementProperties()")
            pagina.wait_for_timeout(300)
            notas.append("Propiedades de poste -> WindowShell OK")
        except Exception as e:
            fallos.append(f"Propiedades de poste: {e}")

        # 2. Popup de propiedades de poste (vía irAElemento) + acción a propiedades
        try:
            pagina.evaluate("window.__e2eApp.mapa.irAElemento(1)")
            pagina.wait_for_selector('[data-shell="popup"]', timeout=6000)
            pagina.wait_for_timeout(500)
            texto = pagina.locator('[data-shell="popup"]').first.inner_text()
            if "POSTE" not in texto.upper() or "EDITAR PROPIEDADES" not in texto.upper():
                fallos.append(f"Popup de poste incompleto: {texto[:140]}")
            _shot(pagina, salida, "07_popup_propiedades.jpg")
            pagina.locator('[data-shell="popup"]').get_by_role(
                "button", name="Editar Propiedades"
            ).click()
            pagina.wait_for_selector(".window-shell-header", timeout=10000)
            pagina.wait_for_timeout(500)
            hdr = pagina.locator(".window-shell-header").first.inner_text()
            if "POSTE" not in hdr.upper():
                fallos.append(f"Editar Propiedades desde popup abrió: {hdr[:80]}")
            pagina.evaluate("window.__e2eApp.ui.closeElementProperties()")
            pagina.wait_for_timeout(300)
            notas.append("Popup de propiedades de poste + editar OK")
        except Exception as e:
            fallos.append(f"Popup de poste: {e}")
            _cerrar_dialogos(pagina)

        # 3. Click izquierdo y derecho reales sobre Caja NAP #5 (geometría renderizada)
        try:
            pagina.evaluate("window.__e2eApp.mapa.irAElemento(5)")
            pagina.wait_for_selector('[data-shell="popup"]', timeout=6000)
            pagina.wait_for_timeout(400)
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(300)
            punto = pagina.evaluate(
                """() => {
                  const m = window.__e2eApp.getMap();
                  const f = window.__e2eApp.mapa.obtenerFeature(5);
                  const p = m.project(f.geometry.coordinates);
                  // Buscar un píxel donde el símbolo de la Caja NAP #5 esté
                  // realmente dibujado (icono/texto tienen offset respecto al ancla).
                  for (let dy = -4; dy < 850; dy += 6) {
                    for (let dx = -4; dx < 1402; dx += 6) {
                      const q = m.queryRenderedFeatures(new window.maplibregl.Point(dx, dy));
                      if (q.some(x => String(x.properties.id) === "5")) {
                        return { x: dx, y: dy };
                      }
                    }
                  }
                  return { x: p.x, y: p.y };
                }"""
            )
            caja = pagina.locator("#map").bounding_box()
            x = caja["x"] + punto["x"]
            y = caja["y"] + punto["y"]
            pagina.mouse.click(x, y)
            pagina.wait_for_selector('[data-shell="popup"]', timeout=5000)
            texto = pagina.locator('[data-shell="popup"]').first.inner_text()
            if "EDITAR PROPIEDADES" not in texto.upper():
                fallos.append(f"Popup (click real) sin acción Editar Propiedades: {texto[:120]}")
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(300)

            pagina.mouse.click(x, y, button="right")
            pagina.wait_for_selector('[data-shell="popup"]', timeout=5000)
            texto = pagina.locator('[data-shell="popup"]').first.inner_text()
            if "EDITAR PROPIEDADES" not in texto.upper() or "MOVER OBJETO" not in texto.upper():
                fallos.append(f"Menú contextual incompleto: {texto[:160]}")
            _shot(pagina, salida, "08_menu_contextual.jpg")
            pagina.locator('[data-shell="popup"]').get_by_role(
                "button", name="Editar Propiedades"
            ).click()
            pagina.wait_for_selector(".window-shell-header", timeout=10000)
            pagina.wait_for_timeout(400)
            hdr = pagina.locator(".window-shell-header").first.inner_text()
            if "CAJA" not in hdr.upper():
                fallos.append(f"Acción menú contextual abrió: {hdr[:80]}")
            pagina.evaluate("window.__e2eApp.ui.closeElementProperties()")
            pagina.wait_for_timeout(300)
            notas.append("Popup y menú contextual (clicks reales) OK")
        except Exception as e:
            fallos.append(f"Popup/menú contextual: {e}")
            _cerrar_dialogos(pagina)

        # 4. Menú de poste durante trazado de cable
        try:
            pagina.evaluate(
                """() => {
                  window.__paso = false;
                  window.__e2eApp.ui.openCablePosteMenu({
                    x: 420, y: 260, nombre: 'Poste 8 m', esArmario: false,
                    onAnclar: () => { window.__ancla = true; },
                    onPaso: () => { window.__paso = true; },
                  });
                }"""
            )
            pagina.wait_for_selector('[data-shell="popup"]', timeout=5000)
            texto = pagina.locator('[data-shell="popup"]').first.inner_text()
            if "PUNTO DE PASO" not in texto.upper():
                fallos.append(f"Menú de poste en trazado sin opción de paso: {texto[:120]}")
            pagina.get_by_role("button", name="Solo marcar como punto de paso").click()
            pagina.wait_for_timeout(300)
            estado = pagina.evaluate("({paso: window.__paso, popups: document.querySelectorAll('[data-shell=popup]').length})")
            if not estado["paso"] or estado["popups"]:
                fallos.append(f"Menú de poste en trazado no ejecutó/cerró: {estado}")
            notas.append("CablePosteMenu (paso/anclar) OK")
        except Exception as e:
            fallos.append(f"CablePosteMenu: {e}")

        # 5. Armario / POP en WindowShell
        try:
            pagina.evaluate("window.__e2eApp.ui.openArmarioProps(3)")
            pagina.wait_for_selector(".window-shell-header", timeout=10000)
            pagina.wait_for_timeout(1200)
            info = pagina.evaluate(
                """() => {
                  const h = document.querySelector('.window-shell-header');
                  const root = h ? h.parentElement : null;
                  return {
                    header: h ? h.innerText : '',
                    combos: root ? [...root.querySelectorAll('button[role="combobox"]')].map(b => b.innerText.trim()) : [],
                  };
                }"""
            )
            if "POP / ARMARIO" not in info["header"].upper():
                fallos.append(f"Armario no usa WindowShell: {info['header'][:80]}")
            if not any("Armario OLT HUB" in c for c in info["combos"]):
                fallos.append(f"Armario no cargó el catálogo de tipos: {info['combos']}")
            _shot(pagina, salida, "09_armario_window.jpg")
            pagina.evaluate("window.__e2eApp.ui.closeArmarioProps()")
            pagina.wait_for_timeout(300)
            notas.append("ArmarioProps WindowShell OK")
        except Exception as e:
            fallos.append(f"ArmarioProps: {e}")

        # 6. Splitter en WindowShell + submodal de historial
        try:
            pagina.evaluate("window.__e2eApp.ui.openSplitterInspector(3, { elemId: 3 })")
            pagina.wait_for_timeout(1500)
            headers = pagina.locator(".window-shell-header").all_inner_texts()
            if not any("PROPIEDADES DE SPLITTER" in h.upper() for h in headers):
                fallos.append(f"Splitter no usa WindowShell: {headers[:2]}")
            _shot(pagina, salida, "10_splitter_window.jpg")
            pagina.get_by_role("button", name="Configuraciones de los puertos").click()
            pagina.wait_for_timeout(400)
            pagina.get_by_role("button", name="Historial de cambios").click()
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            pagina.wait_for_timeout(500)
            dlg = pagina.locator('[role="dialog"]').last.inner_text()
            if "HISTORIAL DE CAMBIOS" not in dlg.upper():
                fallos.append(f"Submodal historial sin ModalShell: {dlg[:100]}")
            _shot(pagina, salida, "11_splitter_historial.jpg")
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(300)
            _cerrar_dialogos(pagina)
            pagina.evaluate("window.__e2eApp.ui.closeSplitterInspector()")
            pagina.wait_for_timeout(300)
            notas.append("Splitter WindowShell + submodal Historial OK")
        except Exception as e:
            fallos.append(f"Splitter: {e}")
            _cerrar_dialogos(pagina)

        # 7. Extremos de cable + prompt de reserva
        try:
            pagina.evaluate(
                """() => window.__e2eApp.ui.openCableExtremos({
                  cableId: 7, cableName: 'Cable 96 hilos',
                  instProps: { extremo_A_id: 1, extremo_B_id: 2, reserva_A_m: 5, reserva_B_m: 3 }
                })"""
            )
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            dlg = pagina.locator('[role="dialog"]').last.inner_text()
            if "EXTREMOS Y RESERVAS" not in dlg.upper():
                fallos.append(f"Extremos sin ModalShell: {dlg[:100]}")
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(300)
            pagina.evaluate(
                """() => {
                  window.__reservaVal = null;
                  window.__e2eApp.ui.openReservaPrompt({ onConfirm: (v) => { window.__reservaVal = v; } });
                }"""
            )
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            pagina.locator('[role="dialog"]').get_by_role(
                "button", name="Sin reserva", exact=True
            ).click()
            pagina.wait_for_timeout(300)
            estado = pagina.evaluate("({val: window.__reservaVal, dialogs: document.querySelectorAll('[role=dialog]').length})")
            if estado["val"] != 0 or estado["dialogs"]:
                fallos.append(f"Prompt de reserva no confirmó/cerró: {estado}")
            notas.append("CableExtremos + ReservaPrompt ModalShell OK")
        except Exception as e:
            fallos.append(f"CableExtremos/Reserva: {e}")
            _cerrar_dialogos(pagina)

        # 8. PopDialogs: slot, señal y menú de línea
        try:
            pagina.evaluate(
                """() => {
                  window.__slot = null;
                  window.__e2eApp.ui.openSlotConfig({
                    eqId: 1, slotIdx: 0, sNum: 1, tarjeta: 'GTGH 16P', puertos: 16, potencia: 6,
                    onSave: async (d) => { window.__slot = d; },
                  });
                }"""
            )
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            pagina.locator('[role="dialog"]').get_by_role("button", name="Guardar Slot").click()
            pagina.wait_for_timeout(350)
            if pagina.evaluate("window.__slot") is None:
                fallos.append("Slot config no guardó")

            pagina.evaluate(
                """() => {
                  window.__sig = null;
                  window.__e2eApp.ui.openSignalConfig({
                    epLabel: 'Hilo 1 · OLT', initialType: 'ENLACE', initialTx: -2,
                    onConfirm: (t, x) => { window.__sig = { t, x }; },
                  });
                }"""
            )
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            pagina.locator('[role="dialog"]').get_by_role("button", name="Empezar").click()
            pagina.wait_for_timeout(300)
            if pagina.evaluate("window.__sig") is None:
                fallos.append("Signal config no confirmó")

            pagina.evaluate(
                """() => {
                  window.__luz = false;
                  window.__e2eApp.ui.openLineMenu({
                    x: 350, y: 250, connId: 1, fromLabel: 'OLT 8 PON', toLabel: 'Caja NAP 16',
                    onLightLeft: () => { window.__luz = true; },
                  });
                }"""
            )
            pagina.wait_for_selector('[data-shell="popup"]', timeout=5000)
            pagina.get_by_role("button", name="Luz Izq").click()
            pagina.wait_for_timeout(300)
            if not pagina.evaluate("window.__luz") or pagina.locator('[data-shell="popup"]').count():
                fallos.append("Menú de línea no ejecutó/cerró")
            notas.append("PopDialogs (slot/señal/línea) OK")
        except Exception as e:
            fallos.append(f"PopDialogs: {e}")
            _cerrar_dialogos(pagina)

        # 9. OTDR modal + popup de resultado
        try:
            pagina.evaluate(
                """() => window.__e2eApp.ui.openOtdrModal({
                  mode: 'global', cables: [{ id: 7, nombre: 'Cable 96 hilos', distanciaAprox: 120 }], cableId: 7
                })"""
            )
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            pagina.locator('[role="dialog"] input[type="number"]').fill("30")
            pagina.wait_for_timeout(350)
            dlg = pagina.locator('[role="dialog"]').last.inner_text()
            if "LOCALIZADOR DE FALLAS OTDR" not in dlg.upper():
                fallos.append(f"OTDR sin ModalShell: {dlg[:100]}")
            if "GEOMETRÍA NO DISPONIBLE" not in dlg.upper():
                fallos.append("OTDR no avisó falta de geometría del cable sintético")
            _shot(pagina, salida, "12_otdr_modal.jpg")
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(300)

            pagina.evaluate(
                """() => window.__e2eApp.ui.openOtdrResult({
                  coordFalla: [-72.225, 7.766], cableNombre: 'Cable 96 hilos', distanciaM: 30,
                  detalleUbicacion: 'A 12.5 m del Poste #1', atenuacionEstimadaDb: 0.01,
                })"""
            )
            pagina.wait_for_selector('[data-shell="otdr-window"]', timeout=5000)
            pop = pagina.locator('[data-shell="otdr-window"]').first.inner_text()
            if "POSIBLE FALLA" not in pop.upper() or "DESACTIVAR OTDR" not in pop.upper():
                fallos.append(f"Ventana flotante OTDR incompleta: {pop[:120]}")
            _shot(pagina, salida, "13_otdr_flotante.jpg")
            # Debe superponerse como la ventana de pasar luz (z 560000 > modal 110000).
            z_otdr = pagina.evaluate(
                """() => Number(getComputedStyle(document.querySelector('[data-shell="otdr-window"]')).zIndex)"""
            )
            if z_otdr < 560000:
                fallos.append(f"Ventana OTDR con z-index insuficiente: {z_otdr}")
            pagina.get_by_role("button", name="Desactivar OTDR / Limpiar Marca").click()
            pagina.wait_for_timeout(300)
            if pagina.locator('[data-shell="otdr-window"]').count():
                fallos.append("Ventana OTDR no cerró al desactivar")
            notas.append("OTDR modal + ventana flotante de desactivación OK")
        except Exception as e:
            fallos.append(f"OTDR: {e}")
            _cerrar_dialogos(pagina)

        # 10. Proyecto (ModalShell)
        try:
            pagina.locator('button[title="Crear nuevo proyecto"]').click()
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            dlg = pagina.locator('[role="dialog"]').last.inner_text()
            if "CREAR NUEVO PROYECTO FTTH" not in dlg.upper():
                fallos.append(f"Modal de proyecto incorrecto: {dlg[:100]}")
            pagina.locator('[role="dialog"]').last.get_by_role("button", name="Cancelar").click()
            pagina.wait_for_timeout(300)
            notas.append("ProjectManager ModalShell OK")
        except Exception as e:
            fallos.append(f"ProjectManager: {e}")
            _cerrar_dialogos(pagina)

        # 11. Cambio de contraseña (ModalShell)
        try:
            pagina.locator("#auth-user-mount button").first.click()
            pagina.wait_for_timeout(300)
            pagina.get_by_role("menuitem", name="Cambiar contraseña").click()
            pagina.wait_for_selector('[role="dialog"]', timeout=5000)
            dlg = pagina.locator('[role="dialog"]').last.inner_text()
            if "CAMBIAR CONTRASEÑA" not in dlg.upper():
                fallos.append(f"Modal de contraseña incorrecto: {dlg[:100]}")
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(300)
            notas.append("AuthUser cambio de contraseña ModalShell OK")
        except Exception as e:
            fallos.append(f"AuthUser: {e}")
            _cerrar_dialogos(pagina)

        # 12. Trazabilidad (ShellHeader compacto)
        try:
            pagina.evaluate(
                """() => window.__e2eApp.ui.openTrace({
                  activa: true, direccion: 'left', origen: 'OLT 8 PON', potencia: -3.2,
                  items: ['OLT 8 PON', 'Splitter 1x8 AF', 'Caja NAP 16', 'Cliente 1'],
                  summary: { tramos: 2, fusiones: 1, cables: 1 }
                })"""
            )
            pagina.wait_for_timeout(500)
            headers = pagina.locator(".window-shell-header").all_inner_texts()
            if not any("LUZ ACTIVA" in h.upper() for h in headers):
                fallos.append(f"TraceInspector sin ShellHeader: {headers[:1]}")
            pagina.evaluate("() => window.__e2eApp.ui.closeTrace()")
            pagina.wait_for_timeout(300)
            pagina.evaluate("window.__e2eApp.ui.setCommData({ commOn: true, rows: [{ kind: 'PON', txt: 'PON ► der' }] })")
            pagina.wait_for_timeout(300)
            headers = pagina.locator(".window-shell-header").all_inner_texts()
            if not any("RED ACTIVA" in h.upper() for h in headers):
                fallos.append("Comunicación sin ShellHeader")
            pagina.evaluate("window.__e2eApp.ui.setCommData({ commOn: false, rows: [] })")
            pagina.wait_for_timeout(300)
            notas.append("Trace/Comm ShellHeader OK")
        except Exception as e:
            fallos.append(f"Trace: {e}")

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
    print("OK: todos los emergentes usan Window/Panel/Modal/Popup Shell.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
