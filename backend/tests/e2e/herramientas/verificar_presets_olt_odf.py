"""Verificación de presets híbridos OLT/ODF en la isla de Tipos."""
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
    ap.add_argument("--url", default="http://127.0.0.1:8031/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--out", default="docs/depuracion/presets_olt_odf")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:5]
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
        pagina.on("dialog", lambda d: d.accept())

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

        def abrir_categoria(cat: str) -> None:
            pagina.locator("#btn-menu-tipos").click()
            pagina.wait_for_timeout(350)
            pagina.locator(f'.sub-tipo-btn[data-clave="{cat}"]').click()
            pagina.wait_for_timeout(1200)

        creados: list[int] = []

        # ── OLT: preset C-Data 16P ──────────────────────────────────────
        abrir_categoria("olt")
        pagina.get_by_role("button", name="Nuevo OLT").click()
        pagina.wait_for_timeout(700)
        pagina.locator("form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="C-Data FD6000-16G (16P GPON, 1U)").click()
        pagina.wait_for_timeout(700)
        nombre_olt = f"CDATA-E2E-{sufijo}"
        pagina.locator('form input[required]').fill(nombre_olt)
        pagina.screenshot(path=str(salida / "01_olt_cdata.png"), full_page=True)
        pagina.get_by_role("button", name="Guardar Plantilla").click()
        pagina.wait_for_timeout(1500)

        tipos_olt = api("GET", f"/api/tipos/olt?proyecto_id={args.proyecto}").get("data") or []
        olt = next((t for t in tipos_olt if t.get("nombre_id") == nombre_olt), None)
        if not olt:
            fallos.append("No se guardó la OLT C-Data")
        else:
            creados.append(olt["id"])
            props = olt.get("propiedades") or {}
            if props.get("marca") != "C-Data" or props.get("modelo") != "FD6000-16G":
                fallos.append(f"Marca/modelo C-Data incorrectos: {props.get('marca')} / {props.get('modelo')}")
            if int(props.get("puertos_pon") or 0) != 16:
                fallos.append(f"PON esperados 16, hay {props.get('puertos_pon')}")
            if props.get("preset_olt") != "cdata_fd6000_16g":
                fallos.append(f"preset_olt no guardado: {props.get('preset_olt')}")
            notas.append(f"OLT C-Data #{olt['id']} guardada con {props.get('puertos_pon')} PON")

        # ── OLT: preset ZTE C600 modular ────────────────────────────────
        pagina.get_by_role("button", name="Nuevo OLT").click()
        pagina.wait_for_timeout(600)
        pagina.locator("form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(300)
        pagina.get_by_role("option", name="ZTE ZXA10 C600 (Modular, configurable)").click()
        pagina.wait_for_timeout(700)
        texto_mod = pagina.locator("form").inner_text().lower()
        if "tarjetas / slots" not in texto_mod:
            fallos.append("No apareció el editor de slots para ZTE C600")
        if "total pon" not in texto_mod:
            fallos.append("No aparece el total PON del editor de slots")
        pagina.screenshot(path=str(salida / "02_olt_c600_slots.png"), full_page=True)
        pagina.get_by_role("button", name="Cancelar").click()
        pagina.wait_for_timeout(400)

        # ── ODF: preset 144 puertos ─────────────────────────────────────
        pagina.evaluate("() => { try { window.FTTHTipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("odf")
        pagina.get_by_role("button", name="Nuevo ODF").click()
        pagina.wait_for_timeout(700)
        pagina.locator("form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="ODF 144 puertos · 12 bandejas × 12 (4U)").click()
        pagina.wait_for_timeout(700)
        nombre_odf = f"ODF144-E2E-{sufijo}"
        pagina.locator('form input[required]').fill(nombre_odf)
        pagina.screenshot(path=str(salida / "03_odf_144.png"), full_page=True)
        pagina.get_by_role("button", name="Guardar Plantilla").click()
        pagina.wait_for_timeout(1500)

        tipos_odf = api("GET", f"/api/tipos/odf?proyecto_id={args.proyecto}").get("data") or []
        odf = next((t for t in tipos_odf if t.get("nombre_id") == nombre_odf), None)
        if not odf:
            fallos.append("No se guardó el ODF 144")
        else:
            creados.append(odf["id"])
            props = odf.get("propiedades") or {}
            if int(props.get("puertos") or 0) != 144:
                fallos.append(f"ODF puertos esperados 144, hay {props.get('puertos')}")
            if int(props.get("bandejas") or 0) != 12 or int(props.get("puertos_bandeja") or 0) != 12:
                fallos.append(f"ODF bandejas/por incorrectos: {props.get('bandejas')} x {props.get('puertos_bandeja')}")
            if props.get("conector") != "SC/APC":
                fallos.append(f"ODF conector esperado SC/APC, hay {props.get('conector')}")
            if props.get("preset_odf") != "odf_144_4u":
                fallos.append(f"preset_odf no guardado: {props.get('preset_odf')}")
            notas.append(f"ODF #{odf['id']} guardado con {props.get('puertos')} puertos y conector {props.get('conector')}")

        # ── OLT manual (sin preset) ────────────────────────────────────
        pagina.evaluate("() => { try { window.FTTHTipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("olt")
        pagina.get_by_role("button", name="Nuevo OLT").click()
        pagina.wait_for_timeout(600)
        nombre_manual = f"MANUAL-E2E-{sufijo}"
        pagina.locator('form input[required]').fill(nombre_manual)
        pagina.get_by_role("button", name="Guardar Plantilla").click()
        pagina.wait_for_timeout(1500)
        tipos_olt = api("GET", f"/api/tipos/olt?proyecto_id={args.proyecto}").get("data") or []
        manual = next((t for t in tipos_olt if t.get("nombre_id") == nombre_manual), None)
        if not manual:
            fallos.append("No se guardó la OLT manual")
        else:
            creados.append(manual["id"])
            props = manual.get("propiedades") or {}
            if int(props.get("puertos_pon") or 0) != 16:
                fallos.append(f"OLT manual: PON esperados 16, hay {props.get('puertos_pon')}")
            if props.get("preset_olt"):
                fallos.append("La OLT manual no debe guardar preset_olt")
            notas.append(f"OLT manual #{manual['id']} guardada con {props.get('puertos_pon')} PON")

        # Limpieza
        for tid in creados:
            api("DELETE", f"/api/tipos/{tid}")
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
    print(f"\nOK: presets OLT/ODF verificados. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
