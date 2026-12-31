"""Regresión: OTDR lanzado desde el diagrama de caja debe mostrar una ventana
flotante superpuesta (como la de pasar luz) y permitir desactivar/limpiar el
punto rojo del mapa.

Requiere una copia sintética de la BD (no usar la BD real).
"""
from __future__ import annotations

import argparse
import re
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
    pagina.wait_for_timeout(2500)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8075/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--caja-id", type=int, default=5)
    ap.add_argument("--armario-id", type=int, default=3)
    ap.add_argument("--out", default="docs/depuracion/motor_estilo")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []
    cable_id = None

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        consola: list[str] = []
        pageerrors: list[str] = []
        pagina.on("console", lambda m: consola.append(m.text) if m.type == "error" else None)
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))
        _login(pagina, args.url, args.username, args.password)
        # Prueba el caso mas adverso: sistema con animaciones reducidas.
        pagina.emulate_media(reduced_motion="reduce")
        consola.clear()
        pageerrors.clear()

        try:
            cable_id = pagina.evaluate(
                """async ([cajaId, armarioId]) => {
                  const ts = await (await fetch('/api/tipos/cables?proyecto_id=1')).json();
                  const tipoId = Array.isArray(ts) && ts[0] ? ts[0].id : null;
                  const body = {
                    proyecto_id: 1, tipo_id: tipoId, categoria: 'cables',
                    coords_json: [[-72.2201, 7.7701], [-72.2209, 7.7709]],
                    propiedades_instancia: {
                      nombre: 'CABLE OTDR REGRESION',
                      extremo_A_id: cajaId, extremo_B_id: armarioId,
                      postes_intermedios: [1],
                    },
                  };
                  const r = await fetch('/api/elementos/', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                  });
                  if (!r.ok) return null;
                  const d = await r.json();
                  return d && d.properties && d.properties.id;
                }""",
                [args.caja_id, args.armario_id],
            )
            if not cable_id:
                fallos.append("No se pudo crear el cable sintético para la prueba OTDR")
            else:
                pagina.evaluate("async () => { await window.__e2eApp.mapa.cargarTodosElementos(); }")
                pagina.wait_for_timeout(1200)
                pagina.evaluate(
                    "(id) => window.__e2eApp.popPapel.abrir(id, {categoria:'cajanap'})",
                    args.caja_id,
                )
                pagina.wait_for_selector("#pop-papel-modal:not(.hidden)", timeout=15000)
                pagina.wait_for_timeout(1200)
                pagina.locator('#pop-papel-modal [data-action="v7-otdr-left"]').click()
                pagina.wait_for_selector('#shadcn-portal-root [role="dialog"]', timeout=5000)
                pagina.select_option("#v7-otdr-cable-sel", str(cable_id))
                pagina.fill("#v7-otdr-distancia", "30")
                pagina.wait_for_timeout(300)
                prev = pagina.locator("#v7-otdr-preview-box").inner_text()
                if "30.0 m" not in prev:
                    fallos.append(f"La previsualización OTDR no calculó 30 m: {prev[:100]}")
                pagina.locator("#v7-otdr-btn-localizar").click()
                pagina.wait_for_selector('[data-shell="otdr-window"]', timeout=8000)
                pagina.wait_for_timeout(500)
                ventana = pagina.locator('[data-shell="otdr-window"]').first.inner_text()
                if "POSIBLE FALLA" not in ventana.upper() or "DESACTIVAR OTDR" not in ventana.upper():
                    fallos.append(f"Ventana flotante OTDR incompleta: {ventana[:120]}")
                z = pagina.evaluate(
                    """() => Number(getComputedStyle(document.querySelector('[data-shell="otdr-window"]')).zIndex)"""
                )
                if z < 560000:
                    fallos.append(f"Ventana OTDR no se superpone con z suficiente: {z}")
                vis = pagina.evaluate(
                    """() => {
                      const m = window.__e2eApp.getMap();
                      return m.getLayer('ftth-otdr-point-layer')
                        ? m.getLayoutProperty('ftth-otdr-point-layer', 'visibility') || 'visible'
                        : 'no-layer';
                    }"""
                )
                if vis == "none":
                    fallos.append("La capa del punto rojo OTDR no quedó visible")
                pulso = pagina.evaluate(
                    """async () => {
                      const m = window.__e2eApp.getMap();
                      const capa = 'ftth-otdr-pulse-layer';
                      const existe = !!m.getLayer(capa);
                      const vis = existe ? (m.getLayoutProperty(capa, 'visibility') || 'visible') : 'no-layer';
                      const radios = [];
                      const radiosPunto = [];
                      if (existe) {
                        for (let i = 0; i < 4; i++) {
                          radios.push(Number(m.getPaintProperty(capa, 'circle-radius')));
                          radiosPunto.push(Number(m.getPaintProperty('ftth-otdr-point-layer', 'circle-radius')));
                          await new Promise(r => setTimeout(r, 230));
                        }
                      }
                      return { existe, vis, radios, radiosPunto };
                    }"""
                )
                if not pulso.get("existe") or pulso.get("vis") == "none":
                    fallos.append(f"La capa de pulso OTDR no quedó visible: {pulso}")
                elif len({round(float(r), 2) for r in pulso.get("radios") or []}) < 2:
                    fallos.append(f"El círculo OTDR no pulsa (radio constante): {pulso.get('radios')}")
                elif len({round(float(r), 2) for r in pulso.get("radiosPunto") or []}) < 2:
                    fallos.append(f"El punto central OTDR no late (radio constante): {pulso.get('radiosPunto')}")
                pagina.screenshot(
                    path=str(salida / "14_otdr_diagrama_caja.jpg"),
                    type="jpeg",
                    quality=85,
                )

                # Registrar incidencia y exportar KML (la exportación reutiliza el registro)
                pagina.get_by_role("button", name="Registrar falla").click()
                pagina.wait_for_function(
                    """() => {
                      const w = document.querySelector('[data-shell="otdr-window"]');
                      return !!w && /EV-OTDR-\\d+-\\d+/.test(w.innerText || '');
                    }""",
                    timeout=8000,
                )
                ventana2 = pagina.locator('[data-shell="otdr-window"]').first.inner_text()
                mcod = re.search(r"EV-OTDR-\d+-\d+", ventana2)
                codigo = mcod.group(0) if mcod else ""
                eventos = pagina.evaluate(
                    "async () => (await (await fetch('/api/otdr/eventos?proyecto_id=1')).json())"
                )
                ev = next((e for e in eventos if e.get("codigo") == codigo), None)
                if not ev:
                    fallos.append(f"No quedó registrada la incidencia OTDR {codigo}")
                else:
                    if ev.get("cable_id") != cable_id or ev.get("estado") != "abierto":
                        fallos.append(f"Incidencia OTDR registrada con datos incorrectos: {ev}")
                    if abs(float(ev.get("distancia_m", -1)) - 30.0) > 0.01:
                        fallos.append(f"Distancia OTDR registrada incorrecta: {ev.get('distancia_m')}")
                    ref = ev.get("referencia") or {}
                    if not ref.get("extremoA") or len(ev.get("ruta") or []) < 2:
                        fallos.append(f"Incidencia sin referencias/ruta del mapa: {ev}")
                with pagina.expect_download(timeout=10000) as dl_info:
                    pagina.get_by_role("button", name="Exportar KML").click()
                dl = dl_info.value
                if not str(dl.suggested_filename).lower().endswith(".kml"):
                    fallos.append(f"KML descargado con nombre inesperado: {dl.suggested_filename}")
                kml = Path(dl.path()).read_text(encoding="utf-8")
                if "<kml" not in kml or codigo not in kml or "Traza OTDR" not in kml or "<Point>" not in kml:
                    fallos.append(f"KML exportado incompleto: {kml[:160]}")
                notas.append(f"OTDR incidencia {codigo} registrada + KML exportado + pulso animado")

                pagina.get_by_role("button", name="Desactivar OTDR / Limpiar Marca").click()
                pagina.wait_for_timeout(400)
                if pagina.locator('[data-shell="otdr-window"]').count():
                    fallos.append("La ventana OTDR no se cerró al desactivar")
                vis2 = pagina.evaluate(
                    """() => {
                      const m = window.__e2eApp.getMap();
                      return m.getLayer('ftth-otdr-point-layer')
                        ? (m.getLayoutProperty('ftth-otdr-point-layer', 'visibility') || 'visible')
                        : 'no-layer';
                    }"""
                )
                if vis2 != "none" and vis2 != "no-layer":
                    fallos.append(f"La marca roja OTDR siguió visible tras desactivar: {vis2}")
                pulso2 = pagina.evaluate(
                    """() => {
                      const m = window.__e2eApp.getMap();
                      return m.getLayer('ftth-otdr-pulse-layer')
                        ? (m.getLayoutProperty('ftth-otdr-pulse-layer', 'visibility') || 'visible')
                        : 'no-layer';
                    }"""
                )
                if pulso2 != "none" and pulso2 != "no-layer":
                    fallos.append(f"El pulso OTDR siguió visible tras desactivar: {pulso2}")
                notas.append(f"OTDR desde diagrama de caja (cable #{cable_id}): flotante + pulso + exportar + desactivar OK")
        except Exception as exc:
            fallos.append(f"Flujo OTDR desde diagrama: {exc}")
        finally:
            if cable_id:
                try:
                    pagina.evaluate(
                        "async (id) => { await fetch('/api/elementos/' + id, {method:'DELETE'}); }",
                        cable_id,
                    )
                except Exception:
                    pass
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
    print("OK: OTDR desde diagrama muestra ventana flotante, pulso, registro y exportación KML desactivable.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
