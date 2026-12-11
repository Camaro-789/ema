"""Verificación visual/manual de OLT/ONT (Fase D).

Uso (desde backend/):
    python tests/e2e/herramientas/verificar_olt_faseD.py \
        --url http://127.0.0.1:8024 --username admin --password 12345678 \
        --out ../docs/depuracion/olt_faseD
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
    ap.add_argument("--url", default="http://127.0.0.1:8024/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--out", default="docs/depuracion/olt_faseD")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    fallos: list[str] = []
    notas: list[str] = []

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

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.wait_for_timeout(4000)
        errores.clear()

        def api(method: str, path: str, body=None) -> dict:
            return pagina.evaluate(
                """async ([m,p,b])=>{const o={method:m,headers:{}};if(b!=null){o.headers['Content-Type']='application/json';o.body=JSON.stringify(b);}const r=await fetch(p,o);const d=await r.json().catch(()=>({}));return {ok:r.ok,status:r.status,data:d};}""",
                [method, path, body],
            )

        # La verificación corre sobre una copia: limpiar OLTs previas deja solo
        # la recién creada y evita seleccionar la equivocada.
        previos = api("GET", f"/api/elementos/todos?proyecto_id={args.proyecto}")
        for f in (previos.get("data") or {}).get("features", []):
            if str(f.get("properties", {}).get("categoria", "")).lower() == "olt":
                api("DELETE", f"/api/elementos/{f['properties']['id']}")

        tipos = api("GET", f"/api/tipos/olt?proyecto_id={args.proyecto}")
        tipo_id = (tipos.get("data") or [{}])[0].get("id")
        creado = api("POST", "/api/elementos/", {
            "proyecto_id": args.proyecto,
            "tipo_id": tipo_id,
            "categoria": "olt",
            "lat": 8.2,
            "lon": -70.2,
            "propiedades_instancia": {"nombre": f"OLT E2E {sufijo}"},
        })
        olt_id = (creado.get("data", {}).get("properties") or {}).get("id")
        if not olt_id:
            print("No se pudo crear la OLT:", creado)
            navegador.close()
            return 1
        notas.append(f"OLT creada: #{olt_id}")

        pagina.locator("#btn-olt").click()
        pagina.get_by_role("button", name="Sincronizar").wait_for(timeout=10000)
        pagina.wait_for_timeout(1500)
        pagina.screenshot(path=str(salida / "01_olt.png"), full_page=True)

        pagina.get_by_role("button", name="Sincronizar").click()
        pagina.wait_for_selector("text=Sincronizado:", timeout=15000)
        pagina.wait_for_timeout(1200)
        texto = pagina.inner_text("body")
        if "SIM" not in texto and "OLTTEST" not in texto:
            fallos.append("No aparecen seriales de ONUs tras sincronizar")
        if "degradado" not in texto.lower() and "offline" not in texto.lower():
            fallos.append("No aparecen estados degradado/offline")
        pagina.screenshot(path=str(salida / "02_sincronizado.png"), full_page=True)

        pagina.fill('input[placeholder="Serial"]', f"E2E-{sufijo}")
        pagina.get_by_role("button", name="Aprovisionar").click()
        pagina.wait_for_selector("text=ONU aprovisionada.", timeout=15000)
        pagina.wait_for_timeout(800)
        if f"E2E-{sufijo}" not in pagina.inner_text("body"):
            fallos.append("La ONU aprovisionada no aparece en el inventario")
        pagina.screenshot(path=str(salida / "03_aprovisionada.png"), full_page=True)

        # Reconocer la primera alarma activa.
        try:
            pagina.get_by_role("button", name="Reconocer").first.click(timeout=8000)
            pagina.wait_for_timeout(800)
        except Exception:
            notas.append("No había alarmas activas para reconocer")

        # Verificación por API
        onus = api("GET", f"/api/olt/elementos/{olt_id}/onus")
        alarmas = api("GET", f"/api/olt/elementos/{olt_id}/alarmas")
        notas.append(f"ONUs en API: {len(onus.get('data') or [])}")
        notas.append(f"Alarmas en API: {len(alarmas.get('data') or [])}")
        if len(onus.get("data") or []) < 5:
            fallos.append("Se esperaban al menos 5 ONUs (4 sincronizadas + 1 aprovisionada)")

        api("DELETE", f"/api/elementos/{olt_id}")
        if errores:
            fallos.extend(errores)
        navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: OLT/ONT verificada. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
