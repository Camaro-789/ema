"""E2E de estados OZMap: API canónica, colores en mapa, inspector y cliente.

Requiere una copia sintética de la BD. Modifica elementos de esa copia.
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


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8076/")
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
        pagina.on("console", lambda m: consola.append(m.text) if m.type == "error" else None)
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))
        _login(pagina, args.url, args.username, args.password)
        consola.clear()
        pageerrors.clear()

        datos = pagina.evaluate(
            """async () => {
              const put = async (id, body) => {
                const r = await fetch('/api/elementos/' + id, {
                  method: 'PUT', headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(body),
                });
                return {ok: r.ok, status: r.status};
              };
              const get = async (id) => (await (await fetch('/api/elementos/' + id)).json()).properties;
              await put(5, {propiedades_instancia: {estado_implantacion: 'Certificado'}});
              await put(1, {propiedades_instancia: {usable: false, licensing_status: 'en revision', licensing_protocol: 'EXP-9'}});
              await put(7, {coords_json: [[-72.2201, 7.7701], [-72.2215, 7.7715]], propiedades_instancia: {implantado: false, nombre: 'Cable 96 hilos'}});
              const cliR = await fetch('/api/clientes', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                  proyecto_id: 1, nombre: 'CLIENTE ESTADO RED', lat: 7.7708, lon: -72.2208,
                  estado: 'activo', implantado: false, certificado: false, estado_conexion: 1,
                }),
              });
              const cli = await cliR.json().catch(() => ({}));
              await new Promise(r => setTimeout(r, 200));
              return {
                caja: await get(5), poste: await get(1), cable: await get(7), cliente: cli,
                clienteStatus: cliR.status,
              };
            }"""
        )
        caja = datos["caja"]
        poste = datos["poste"]
        cable = datos["cable"]
        cliente = datos["cliente"]
        notas.append(f"Caja: {caja.get('estado')} color={caja.get('color')}")

        if caja.get("estado") != "certificado" or caja.get("certificado") is not True:
            fallos.append(f"Caja no quedó certificada: {caja.get('estado')}")
        if poste.get("estado") != "no_usable" or poste.get("licensing_status") != 1 or poste.get("color") != "#ef4444":
            fallos.append(f"Poste no refleja usable/licenciamiento: {poste.get('estado')} / {poste.get('licensing_status')} / {poste.get('color')}")
        if cable.get("estado") != "no_implantado" or cable.get("implantado") is not False or cable.get("color") != "#6b7280":
            fallos.append(f"Cable no quedó no implantado: {cable.get('estado')} / {cable.get('color')}")
        if datos["clienteStatus"] not in (200, 201) or cliente.get("estado_red") != "no_implantado" or cliente.get("estado_conexion") != 1:
            fallos.append(f"Cliente sin estado de red OZMap: status={datos['clienteStatus']} data={cliente}")
        cliente_id = cliente.get("id")

        # Mapa: recargar features y acercar a la zona de prueba
        try:
            pagina.evaluate(
                """async () => {
                  await window.__e2eApp.mapa.cargarTodosElementos();
                  window.__e2eApp.getMap().jumpTo({center: [-72.2208, 7.7706], zoom: 19});
                }"""
            )
            pagina.wait_for_function(
                """() => {
                  const src = window.__e2eApp.getMap().getSource('ftth-elementos');
                  const feats = (src && src._data && src._data.features) || [];
                  return feats.some(f => f.properties && f.properties.id === 5 && f.properties.estado === 'certificado')
                    && !!window.__e2eApp.getMap().getLayer('ftth-estado-halo-layer');
                }""",
                timeout=15000,
            )
            pagina.wait_for_timeout(1600)
            pagina.screenshot(
                path=str(salida / "15_estados_mapa.jpg"), type="jpeg", quality=85
            )
            info_mapa = pagina.evaluate(
                """() => {
                  const src = window.__e2eApp.getMap().getSource('ftth-elementos');
                  const feats = (src && src._data && src._data.features) || [];
                  const porId = {};
                  feats.forEach(f => { porId[f.properties.id] = f.properties; });
                  const capa = window.__e2eApp.getMap().getStyle().layers.find(l => l.id === 'ftth-estado-halo-layer');
                  return {
                    caja: porId[5] && { estado: porId[5].estado, color: porId[5].color },
                    poste: porId[1] && { estado: porId[1].estado, color: porId[1].color, lic: porId[1].licensing_status },
                    cable: porId[7] && { estado: porId[7].estado, color: porId[7].color },
                    halo: !!capa,
                  };
                }"""
            )
            notas.append(f"Mapa: {info_mapa}")
            if not info_mapa.get("halo"):
                fallos.append("No se creó la capa de halo de estado")
            if (info_mapa.get("caja") or {}).get("estado") != "certificado":
                fallos.append(f"Mapa no recibió estado de caja: {info_mapa.get('caja')}")
            if (info_mapa.get("poste") or {}).get("estado") != "no_usable":
                fallos.append(f"Mapa no recibió estado de poste: {info_mapa.get('poste')}")
            if (info_mapa.get("cable") or {}).get("estado") != "no_implantado":
                fallos.append(f"Mapa no recibió estado de cable: {info_mapa.get('cable')}")
        except Exception as exc:
            fallos.append(f"Mapa de estados: {exc}")

        # Inspector: cambiar estado de la caja a En proyecto y guardar
        try:
            pagina.evaluate("window.__e2eApp.mapa.showPropertiesModalById(5)")
            pagina.wait_for_selector(".window-shell-header", timeout=10000)
            pagina.wait_for_timeout(700)
            header = pagina.locator(".window-shell-header").first.inner_text()
            if "CERTIFICADO" not in header.upper():
                fallos.append(f"Badge de caja no muestra Certificado: {header[:80]}")
            texto = pagina.locator("body").inner_text().upper()
            if "ESTADO DE RED (OZMAP)" not in texto:
                fallos.append("El inspector no muestra la sección Estado de Red (OZMap)")
            trigger = pagina.locator('button[role="combobox"]').filter(has_text="Certificado").first
            trigger.click()
            pagina.wait_for_timeout(250)
            pagina.get_by_role("option", name="En proyecto").click()
            pagina.wait_for_timeout(250)
            pagina.get_by_role("button", name="Guardar Cambios").click()
            pagina.wait_for_timeout(900)
            actualizado = pagina.evaluate(
                "async () => (await (await fetch('/api/elementos/5')).json()).properties"
            )
            if actualizado.get("estado") != "en_proyecto" or actualizado.get("color") != "#d946ef":
                fallos.append(f"Guardar estado desde UI no aplicó En proyecto: {actualizado.get('estado')} / {actualizado.get('color')}")
            pagina.wait_for_timeout(300)
            pagina.screenshot(
                path=str(salida / "16_estado_ui.jpg"), type="jpeg", quality=85
            )
            pagina.evaluate("window.__e2eApp.ui.closeElementProperties()")
            notas.append("Inspector de estado + guardado OK")
        except Exception as exc:
            fallos.append(f"Inspector de estado: {exc}")
            try:
                pagina.keyboard.press("Escape")
            except Exception:
                pass

        # Limpiar cliente de prueba
        if cliente_id:
            try:
                pagina.evaluate(
                    "async (id) => { await fetch('/api/clientes/' + id, {method: 'DELETE'}); }",
                    cliente_id,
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
    print("OK: estados OZMap en API, mapa, inspector y cliente.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
