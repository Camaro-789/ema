"""Crear caja + armario + cable en una copia de la BD real y verificar que el
cable aparece en los diagramas.

Uso:
    cd backend
    python tests/e2e/herramientas/smoke_cable_diagrama.py \
        --url http://127.0.0.1:8019 --username admin --password 12345678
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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8019/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--proyecto", type=int, default=5)  # sasa
    parser.add_argument("--out", default="docs/depuracion/cable_diagrama")
    args = parser.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("console", lambda msg: errores.append(f"console: {msg.text}")
                  if msg.type == "error" else None)
        pagina.on("dialog", lambda d: d.accept())

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.wait_for_timeout(4000)
        errores.clear()

        def api(method: str, path: str, body: dict | None = None) -> dict:
            return pagina.evaluate(
                """
                async ([method, path, body]) => {
                  const opts = {method, headers: {}};
                  if (body !== null) {
                    opts.headers['Content-Type'] = 'application/json';
                    opts.body = JSON.stringify(body);
                  }
                  const res = await fetch(path, opts);
                  const data = await res.json().catch(() => ({}));
                  return {ok: res.ok, status: res.status, data};
                }
                """,
                [method, path, body],
            )

        tipos = {}
        for cat in ("cajanap", "armario", "cables"):
            r = api("GET", f"/api/tipos/{cat}?proyecto_id={args.proyecto}")
            if r.get("ok") and r["data"]:
                tipos[cat] = r["data"][0]["id"]
            else:
                fallos.append(f"No hay tipo de {cat} en el proyecto {args.proyecto}")
        if len(tipos) < 3:
            raise SystemExit(1)

        elems = api("GET", f"/api/elementos/todos?proyecto_id={args.proyecto}")
        features = (elems.get("data") or {}).get("features", [])
        postes = [f for f in features if (f.get("properties") or {}).get("categoria") == "poste"]
        if not postes:
            fallos.append("No hay postes en el proyecto para probar")
            raise SystemExit(1)
        poste = postes[0]
        pp = poste["properties"] or {}
        plat, plon = pp.get("lat"), pp.get("lon")
        if plat is None or plon is None:
            fallos.append("El primer poste no tiene coordenadas")
            raise SystemExit(1)

        caja = api("POST", "/api/elementos/", {
            "proyecto_id": args.proyecto,
            "tipo_id": tipos["cajanap"],
            "categoria": "cajanap",
            "lat": plat,
            "lon": plon,
            "poste_ref_id": pp.get("id"),
            "propiedades_instancia": {
                "nombre": "CAJA PRUEBA CABLE",
                "estado_implantacion": "Implantado",
            },
        })
        if not caja.get("ok"):
            fallos.append(f"No se pudo crear la caja: {caja}")
            raise SystemExit(1)
        caja_id = (caja["data"].get("properties") or {}).get("id")

        armario = api("POST", "/api/elementos/", {
            "proyecto_id": args.proyecto,
            "tipo_id": tipos["armario"],
            "categoria": "armario",
            "lat": plat + 0.001,
            "lon": plon + 0.001,
            "propiedades_instancia": {
                "nombre": "ARMARIO PRUEBA CABLE",
                "estado_implantacion": "Implantado",
            },
        })
        if not armario.get("ok"):
            fallos.append(f"No se pudo crear el armario: {armario}")
            raise SystemExit(1)
        armario_id = (armario["data"].get("properties") or {}).get("id")

        cable = api("POST", "/api/elementos/", {
            "proyecto_id": args.proyecto,
            "tipo_id": tipos["cables"],
            "categoria": "cables",
            "coords_json": [[plon, plat], [plon + 0.001, plat + 0.001]],
            "propiedades_instancia": {
                "nombre": "CABLE PRUEBA DIAGRAMA",
                "extremo_A_id": caja_id,
                "extremo_B_id": armario_id,
                "postes_intermedios": [pp.get("id")],
            },
        })
        if not cable.get("ok"):
            fallos.append(f"No se pudo crear el cable: {cable}")
            raise SystemExit(1)
        cable_id = (cable["data"].get("properties") or {}).get("id")
        print("Creados:", {"caja": caja_id, "armario": armario_id, "cable": cable_id})

        nodo = api("GET", f"/api/elementos/{caja_id}/nodo")
        datos = nodo.get("data") or {}
        hilos_nodo = datos.get("hilos_que_terminan") or []
        divisibles = datos.get("cables_divisibles") or []
        cables_en_hilos = sorted({
            int(h.get("cable_id") or 0) for h in hilos_nodo
            if int(h.get("cable_id") or 0)
        })
        print("Cables en hilos del nodo:", cables_en_hilos)
        print("Cables divisibles:", [c.get("nombre") or c.get("cable_id") for c in divisibles])
        if int(cable_id) not in cables_en_hilos:
            fallos.append("El cable no aparece en `hilos_que_terminan` del nodo")
        if int(cable_id) not in {int(c.get("cable_id") or 0) for c in divisibles}:
            notas.append("El cable ya está anclado aquí, por eso no aparece como divisible (correcto)")

        # Diagrama lógico
        pagina.evaluate(
            "async (id) => { await window.FTTHDiagrama.abrir(id, {categoria:'cajanap'}); }",
            caja_id,
        )
        try:
            pagina.wait_for_selector("#ftth-diagrama-modal", state="visible", timeout=20000)
            pagina.wait_for_timeout(2000)
            texto = pagina.locator("#ftth-diagrama-modal").inner_text()
            if "CABLE PRUEBA DIAGRAMA" not in texto:
                fallos.append("El cable no se ve en el diagrama lógico")
            pagina.screenshot(path=str(salida / "diagrama_logico.png"), full_page=True)
        except Exception as exc:
            fallos.append(f"Diagrama lógico no abrió: {exc}")
        pagina.evaluate("() => { try { window.FTTHDiagrama.cerrar(); } catch(_) {} }")
        pagina.wait_for_timeout(500)

        # Motor de caja
        pagina.evaluate(
            "async (id) => { await window.FTTHPopPapel.abrir(id, {categoria:'cajanap'}); }",
            caja_id,
        )
        try:
            pagina.wait_for_selector("#pop-papel-modal", state="visible", timeout=20000)
            pagina.wait_for_timeout(2000)
            texto = pagina.locator("#pop-papel-modal").inner_text()
            if "CABLE PRUEBA DIAGRAMA" not in texto:
                fallos.append("El cable no se ve en el motor de caja")
            pagina.screenshot(path=str(salida / "motor_caja.png"), full_page=True)
        except Exception as exc:
            fallos.append(f"Motor de caja no abrió: {exc}")
        pagina.evaluate("() => { try { window.FTTHPopPapel.cerrar(); } catch(_) {} }")

        navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: el cable aparece en ambos diagramas. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
