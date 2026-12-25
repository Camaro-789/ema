"""Smoke test de los motores visuales (armario, caja, manga, cable, diagrama).

Abre cada motor con un elemento real de la BD del servidor, captura errores de
consola y guarda capturas. Sirve como red de seguridad para la depuración.

Uso:
    cd backend
    python tests/e2e/herramientas/smoke_motores.py \
        --url http://127.0.0.1:8015 --username admin --password 12345678
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

# La consola de Windows (cp1252) revienta con emojis de los paneles.
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def _elementos(pagina, proyecto_id: int) -> list[dict]:
    data = pagina.evaluate(
        """
        async (pid) => {
          const res = await fetch(`/api/elementos/todos?proyecto_id=${pid}&_t=${Date.now()}`, {cache:'no-store'});
          if (!res.ok) return {features: []};
          return await res.json();
        }
        """,
        proyecto_id,
    )
    return data.get("features", []) if isinstance(data, dict) else []


def _por_categoria(features: list[dict], categoria: str):
    return [
        f for f in features
        if str((f.get("properties") or {}).get("categoria") or "").lower() == categoria
    ]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8015/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--proyecto", type=int, default=1)
    parser.add_argument("--out", default="docs/depuracion/smoke")
    args = parser.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    errores: list[str] = []
    fallos: list[str] = []
    notas: list[str] = []

    def limpiar() -> None:
        errores.clear()

    def cerrar_seccion(nombre: str) -> None:
        for e in errores:
            fallos.append(f"{nombre}: {e}")
        errores.clear()

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("console", lambda msg: errores.append(f"console: {msg.text}")
                  if msg.type == "error" else None)

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
        pagina.wait_for_timeout(4500)
        # Los 401 de la primera carga (antes de autenticar) no son del motor.
        limpiar()
        pagina.screenshot(path=str(salida / "00_mapa.png"), full_page=True)

        globals_ok = pagina.evaluate(
            """() => ({
              mapa: !!window.__e2eApp?.mapa,
              pop: !!window.__e2eApp?.pop,
              popPapel: !!window.__e2eApp?.popPapel,
              diagrama: !!window.__e2eApp?.diagrama,
              fibraInspector: !!window.__e2eApp?.fibraInspector,
              ui: !!window.__e2eApp?.ui,
              getMap: !!window.__e2eApp?.getMap?.(),
              sinGlobalFTTHMapa: !window.FTTHMapa,
            })"""
        )
        print("API app:", globals_ok)
        for nombre, ok in globals_ok.items():
            if not ok:
                errores.append(f"Falló verificación de API app: {nombre}")
        cerrar_seccion("API app")

        features = _elementos(pagina, args.proyecto)
        print("Elementos:", len(features))

        armarios = _por_categoria(features, "armario")
        cajas = _por_categoria(features, "cajanap")
        mangas = _por_categoria(features, "manga")
        cables = _por_categoria(features, "cables")

        if armarios:
            armario = armarios[0]
            aid = int((armario.get("properties") or {}).get("id"))
            limpiar()
            pagina.evaluate("async (id) => { await window.__e2eApp.pop.abrir(id, {categoria:'armario'}); }", aid)
            try:
                pagina.wait_for_selector("#popModalV25Native", state="visible", timeout=20000)
                pagina.wait_for_timeout(2500)
                pagina.screenshot(path=str(salida / "01_armario.png"), full_page=True)
                texto = pagina.locator("#popModalV25Native").inner_text()[:300]
                print("Armario:", aid, "|", " ".join(texto.split())[:120])
            except Exception as exc:
                errores.append(f"Armario #{aid}: {exc}")
            pagina.evaluate("() => { try { window.__e2eApp.pop.cerrar(); } catch(_) {} }")
            pagina.wait_for_timeout(500)
            cerrar_seccion("Armario")
        else:
            notas.append("No hay armario en la BD sintética")

        for categoria, elementos, archivo in [
            ("cajanap", cajas, "02_caja.png"),
            ("manga", mangas, "03_manga.png"),
        ]:
            if not elementos:
                notas.append(f"No hay {categoria} en la BD sintética")
                continue
            el = elementos[0]
            eid = int((el.get("properties") or {}).get("id"))
            limpiar()
            pagina.evaluate(
                "async ([id, cat]) => { await window.__e2eApp.popPapel.abrir(id, {categoria: cat}); }",
                [eid, categoria],
            )
            try:
                pagina.wait_for_selector("#pop-papel-modal", state="visible", timeout=20000)
                pagina.wait_for_timeout(2500)
                pagina.screenshot(path=str(salida / archivo), full_page=True)
                texto = pagina.locator("#pop-papel-modal").inner_text()[:300]
                print(categoria, ":", eid, "|", " ".join(texto.split())[:120])
            except Exception as exc:
                errores.append(f"{categoria} #{eid}: {exc}")
            pagina.evaluate("() => { try { window.__e2eApp.popPapel.cerrar(); } catch(_) {} }")
            pagina.wait_for_timeout(500)
            cerrar_seccion(categoria)

        if cables:
            cable = cables[0]
            cid = int((cable.get("properties") or {}).get("id"))
            limpiar()
            pagina.evaluate("(id) => window.__e2eApp.fibraInspector.abrir(id)", cid)
            try:
                # El inspector moderno es la isla React; el #ffi-aside legado se oculta.
                pagina.wait_for_selector("text=Propiedades de Fibra", state="visible", timeout=20000)
                pagina.wait_for_timeout(2000)
                pagina.screenshot(path=str(salida / "04_cable.png"), full_page=True)
                texto = pagina.locator("text=Propiedades de Fibra").first.inner_text()[:300]
                print("Cable:", cid, "|", " ".join(texto.split())[:120])
            except Exception as exc:
                errores.append(f"Cable #{cid}: {exc}")
            pagina.evaluate("() => { try { window.__e2eApp.fibraInspector.cerrarInspector(); } catch(_) {} }")
            pagina.wait_for_timeout(500)
            cerrar_seccion("Cable")
        else:
            notas.append("No hay cables en la BD sintética")

        if cajas:
            caja = cajas[0]
            nid = int((caja.get("properties") or {}).get("id"))
            limpiar()
            pagina.evaluate(
                "(id) => window.__e2eApp.diagrama.abrir(id, {categoria:'cajanap'})",
                nid,
            )
            try:
                pagina.wait_for_selector("#ftth-diagrama-modal", state="visible", timeout=20000)
                pagina.wait_for_timeout(2000)
                pagina.screenshot(path=str(salida / "05_diagrama.png"), full_page=True)
                texto = pagina.locator("#ftth-diagrama-modal").inner_text()[:300]
                print("Diagrama:", nid, "|", " ".join(texto.split())[:120])
            except Exception as exc:
                errores.append(f"Diagrama #{nid}: {exc}")
            pagina.evaluate("() => { try { window.__e2eApp.diagrama.cerrar(); } catch(_) {} }")
            pagina.wait_for_timeout(500)
            cerrar_seccion("Diagrama")

        # Módulos React
        limpiar()
        try:
            pagina.locator('button[title="Clientes"]').click()
            pagina.wait_for_selector("text=Clientes / Abonados", timeout=10000)
            pagina.wait_for_timeout(800)
            pagina.screenshot(path=str(salida / "06_clientes.png"), full_page=True)
            pagina.get_by_role("button", name="Cerrar").last.click()
            pagina.wait_for_timeout(400)
        except Exception as exc:
            errores.append(f"Clientes: {exc}")
        cerrar_seccion("Clientes")

        navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: motores abiertos sin errores. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
