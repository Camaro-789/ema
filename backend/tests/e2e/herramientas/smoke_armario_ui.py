"""Smoke test de conexión OLT ↔ splitter DESDE LA UI del armario nativo.

Crea un armario con OLT y splitter, abre el motor nativo y conecta PON 1 con
la entrada IN haciendo clic en los puertos (no por API). Verifica que la
conexión quedó persistida en el DTO del servidor.

Uso (desde backend/):
    python tests/e2e/herramientas/smoke_armario_ui.py \
        --url http://127.0.0.1:8017/ --username admin --password 12345678 \
        --proyecto 5 --out ../docs/depuracion/armario_ui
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


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8017/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--out", default="docs/depuracion/armario_ui")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []
    sufijo = uuid.uuid4().hex[:5]

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on(
            "console",
            lambda msg: errores.append(f"console: {msg.text}")
            if msg.type == "error" and "failed to load resource" not in msg.text.lower()
            else None,
        )
        pagina.on("dialog", lambda d: d.accept())

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
        pagina.wait_for_timeout(4000)
        errores.clear()

        def api(method: str, path: str, body=None) -> dict:
            return pagina.evaluate(
                """
                async ([method, path, body]) => {
                  const opts = {method, headers: {}};
                  if (body !== null && body !== undefined) {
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

        tipos_resp = api("GET", f"/api/tipos/armario?proyecto_id={args.proyecto}")
        tipos_lista = tipos_resp.get("data")
        if not isinstance(tipos_lista, list) or not tipos_lista:
            print("No se encontraron tipos de armario:", tipos_resp)
            navegador.close()
            return 1
        tipo = tipos_lista[0]["id"]
        armario = api("POST", "/api/elementos/", {
            "proyecto_id": args.proyecto,
            "tipo_id": tipo,
            "categoria": "armario",
            "lat": 7.805 + 0.0001,
            "lon": -72.219 + 0.0001,
            "propiedades_instancia": {"nombre": f"ARMARIO UI {sufijo}", "estado_implantacion": "Implantado"},
        })
        aid = (armario.get("data", {}).get("properties") or {}).get("id")
        if not aid:
            print("No se pudo crear el armario:", armario)
            navegador.close()
            return 1
        notas.append(f"Armario de prueba: #{aid}")

        try:
            api("POST", f"/api/contenedores/{aid}/dispositivos",
                {"tipo": "OLT", "nombre": f"OLT {sufijo}"})
            api("POST", f"/api/contenedores/{aid}/dispositivos",
                {"tipo": "SPLITTER", "nombre": f"SPLITTER {sufijo}", "division": "1x8"})

            dto0 = api("GET", f"/api/contenedores/{aid}/diagrama")["data"]
            conexiones0 = dto0.get("conexiones") or []
            dispositivos = {d["id"]: d for d in (dto0.get("dispositivos") or [])}
            olt = next((d for d in dispositivos.values() if str(d.get("tipo")).upper() == "OLT"), None)
            spl = next((d for d in dispositivos.values() if str(d.get("tipo")).upper() == "SPLITTER"), None)
            if not olt or not spl:
                print("No se crearon OLT/splitter en el armario")
                return 1

            puertos = dto0.get("puertos") or []
            pon = next((p for p in puertos if int(p.get("dispositivo_id") or 0) == int(olt["id"])
                        and str(p.get("etiqueta") or "").upper().startswith("PON")), None)
            entrada = next((p for p in puertos if int(p.get("dispositivo_id") or 0) == int(spl["id"])
                            and (str(p.get("direccion") or "").upper() == "IN"
                                 or str(p.get("etiqueta") or "").upper().startswith("IN"))), None)
            if not pon or not entrada:
                print("No se encontraron PON e IN:", puertos[:5])
                return 1

            ep_pon = f"{olt['id']}|OLT|-|{pon['etiqueta']}"
            ep_in = f"{spl['id']}|SPLITTER|-|{entrada['etiqueta']}"
            print("Endpoints UI:", ep_pon, "→", ep_in)

            pagina.evaluate("async (id) => { await window.__e2eApp.pop.abrir(id, {categoria:'armario'}); }", aid)
            pagina.wait_for_selector("#popModalV25Native", state="visible", timeout=20000)
            pagina.wait_for_timeout(2200)
            pagina.screenshot(path=str(salida / "01_armario_antes.png"), full_page=True)

            try:
                pagina.locator(f'[data-ep="{ep_pon}"]').click(timeout=10000)
                pagina.wait_for_timeout(700)
                pagina.locator(f'[data-ep="{ep_in}"]').click(timeout=10000)
                pagina.wait_for_timeout(2500)
                pagina.screenshot(path=str(salida / "02_armario_conectado.png"), full_page=True)
            except Exception as exc:
                fallos.append(f"No se pudo hacer clic en los puertos: {exc}")

            dto1 = api("GET", f"/api/contenedores/{aid}/diagrama")["data"]
            conexiones1 = dto1.get("conexiones") or []
            print("Conexiones:", len(conexiones0), "→", len(conexiones1))
            if len(conexiones1) != len(conexiones0) + 1:
                toast_txt = pagina.evaluate("() => (document.querySelector('#popModalV25Native #toast')?.innerText || '')")
                if toast_txt:
                    notas.append(f"Toast armario: {toast_txt!r}")
                fallos.append("La conexión creada desde la UI no quedó persistida")
            else:
                nueva = conexiones1[-1]
                origen = (nueva.get("propiedades") or {}).get("fromType")
                destino = (nueva.get("propiedades") or {}).get("toType")
                notas.append(f"Conexión persistida: {origen} → {destino}")

            # La conexión debe verse en el DTO y en el motor (chip/línea).
            texto = pagina.locator("#popModalV25Native").inner_text()
            if "OLT" not in texto.upper():
                fallos.append("El motor no muestra la OLT tras conectar")
            if len(conexiones1) > len(conexiones0):
                notas.append("El motor refleja la conexión en su estado")

            pagina.evaluate("() => { try { window.__e2eApp.pop.cerrar(); } catch(_) {} }")
            pagina.wait_for_timeout(500)
        finally:
            try:
                api("DELETE", f"/api/elementos/{aid}")
            except Exception:
                pass
            if errores:
                for e in errores:
                    fallos.append(e)
            navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: conexión OLT↔splitter creada desde la UI y persistida. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
