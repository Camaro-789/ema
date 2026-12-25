"""Verificación de presets híbridos del catálogo (OLT/ODF/Cable/Splitter/Switch)."""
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
        pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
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
        pagina.locator("#tipos-catalog-form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="C-Data FD6000-16G (16P GPON, 1U)").click()
        pagina.wait_for_timeout(700)
        nombre_olt = f"CDATA-E2E-{sufijo}"
        pagina.locator('#tipos-catalog-form input[required]').fill(nombre_olt)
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
        pagina.locator("#tipos-catalog-form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(300)
        pagina.get_by_role("option", name="ZTE ZXA10 C600 (Modular, configurable)").click()
        pagina.wait_for_timeout(700)
        texto_mod = pagina.locator("#tipos-catalog-form").inner_text().lower()
        if "tarjetas / slots" not in texto_mod:
            fallos.append("No apareció el editor de slots para ZTE C600")
        if "total pon" not in texto_mod:
            fallos.append("No aparece el total PON del editor de slots")
        pagina.screenshot(path=str(salida / "02_olt_c600_slots.png"), full_page=True)
        pagina.get_by_role("button", name="Cancelar").click()
        pagina.wait_for_timeout(400)

        # ── ODF: preset 144 puertos ─────────────────────────────────────
        pagina.evaluate("() => { try { window.__e2eApp.tipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("odf")
        pagina.get_by_role("button", name="Nuevo ODF").click()
        pagina.wait_for_timeout(700)
        pagina.locator("#tipos-catalog-form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="ODF 144 puertos · 12 bandejas × 12 (4U)").click()
        pagina.wait_for_timeout(700)
        nombre_odf = f"ODF144-E2E-{sufijo}"
        pagina.locator('#tipos-catalog-form input[required]').fill(nombre_odf)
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

        # ── Cable: preset ADSS 48 hilos ─────────────────────────────────
        pagina.evaluate("() => { try { window.__e2eApp.tipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("cables")
        pagina.get_by_role("button", name="Nuevo Cable").click()
        pagina.wait_for_timeout(700)
        pagina.locator("#tipos-catalog-form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="ADSS 48 Hilos (4 Buffers × 12)").click()
        pagina.wait_for_timeout(700)
        nombre_cable = f"ADSS48-E2E-{sufijo}"
        pagina.locator('#tipos-catalog-form input[required]').fill(nombre_cable)
        pagina.screenshot(path=str(salida / "04_cable_adss48.png"), full_page=True)
        pagina.get_by_role("button", name="Guardar Plantilla").click()
        pagina.wait_for_timeout(1500)

        tipos_cable = api("GET", f"/api/tipos/cables?proyecto_id={args.proyecto}").get("data") or []
        cable = next((t for t in tipos_cable if t.get("nombre_id") == nombre_cable), None)
        if not cable:
            fallos.append("No se guardó el cable ADSS 48")
        else:
            creados.append(cable["id"])
            props = cable.get("propiedades") or {}
            if props.get("estructura") != "con_buffer":
                fallos.append(f"Cable estructura esperada con_buffer, hay {props.get('estructura')}")
            if int(props.get("fibras") or 0) != 48 or int(props.get("looses") or 0) != 4:
                fallos.append(f"Cable fibras/looses incorrectos: {props.get('fibras')} / {props.get('looses')}")
            if props.get("preset_cable") != "adss_48h":
                fallos.append(f"preset_cable no guardado: {props.get('preset_cable')}")
            notas.append(f"Cable ADSS #{cable['id']} guardado con {props.get('fibras')} fibras / {props.get('looses')} looses")

        # ── Cable: preset drop 8 hilos (sin buffer) ─────────────────────
        pagina.evaluate("() => { try { window.__e2eApp.tipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("cables")
        pagina.get_by_role("button", name="Nuevo Cable").click()
        pagina.wait_for_timeout(700)
        pagina.locator("#tipos-catalog-form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="Drop 8 Hilos (Compacto)").click()
        pagina.wait_for_timeout(700)
        nombre_drop = f"DROP8-E2E-{sufijo}"
        pagina.locator('#tipos-catalog-form input[required]').fill(nombre_drop)
        pagina.screenshot(path=str(salida / "04b_cable_drop8.png"), full_page=True)
        pagina.get_by_role("button", name="Guardar Plantilla").click()
        pagina.wait_for_timeout(1500)

        tipos_cable = api("GET", f"/api/tipos/cables?proyecto_id={args.proyecto}").get("data") or []
        drop = next((t for t in tipos_cable if t.get("nombre_id") == nombre_drop), None)
        if not drop:
            fallos.append("No se guardó el cable drop 8")
        else:
            creados.append(drop["id"])
            props = drop.get("propiedades") or {}
            if props.get("estructura") != "drop":
                fallos.append(f"Drop estructura esperada drop, hay {props.get('estructura')}")
            if int(props.get("fibras") or 0) != 8 or int(props.get("looses") or 0) != 1:
                fallos.append(f"Drop fibras/looses incorrectos: {props.get('fibras')} / {props.get('looses')}")
            if props.get("perfil"):
                fallos.append(f"Un drop no debe conservar perfil: {props.get('perfil')}")
            if props.get("preset_cable") != "drop_8h":
                fallos.append(f"preset_cable del drop no guardado: {props.get('preset_cable')}")
            notas.append(f"Cable drop #{drop['id']} guardado con {props.get('fibras')} hilos")

        # ── Splitter: preset 1x16 ──────────────────────────────────────
        pagina.evaluate("() => { try { window.__e2eApp.tipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("splitter")
        pagina.get_by_role("button", name="Nuevo Splitter").click()
        pagina.wait_for_timeout(700)
        pagina.locator("#tipos-catalog-form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="Splitter PLC 1x16 (SC/APC, balanceado)").click()
        pagina.wait_for_timeout(700)
        nombre_splitter = f"SPL16-E2E-{sufijo}"
        pagina.locator('#tipos-catalog-form input[required]').fill(nombre_splitter)
        pagina.screenshot(path=str(salida / "05_splitter_1x16.png"), full_page=True)
        pagina.get_by_role("button", name="Guardar Plantilla").click()
        pagina.wait_for_timeout(1500)

        tipos_spl = api("GET", f"/api/tipos/splitter?proyecto_id={args.proyecto}").get("data") or []
        splitter = next((t for t in tipos_spl if t.get("nombre_id") == nombre_splitter), None)
        if not splitter:
            fallos.append("No se guardó el splitter 1x16")
        else:
            creados.append(splitter["id"])
            props = splitter.get("propiedades") or {}
            if props.get("division") != "1x16":
                fallos.append(f"Splitter división esperada 1x16, hay {props.get('division')}")
            if abs(float(props.get("atenuacion") or 0) - 13.7) > 0.01:
                fallos.append(f"Splitter atenuación esperada 13.7, hay {props.get('atenuacion')}")
            if props.get("preset_splitter") != "spl_1x16":
                fallos.append(f"preset_splitter no guardado: {props.get('preset_splitter')}")
            notas.append(f"Splitter #{splitter['id']} guardado {props.get('division')} a {props.get('atenuacion')} dB")

        # ── Switch: preset 24 puertos ──────────────────────────────────
        pagina.evaluate("() => { try { window.__e2eApp.tipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("switches")
        pagina.get_by_role("button", name="Nuevo Switch").click()
        pagina.wait_for_timeout(700)
        pagina.locator("#tipos-catalog-form").get_by_role("combobox").first.click()
        pagina.wait_for_timeout(350)
        pagina.get_by_role("option", name="Switch 24 puertos (1U)").click()
        pagina.wait_for_timeout(700)
        nombre_switch = f"SW24-E2E-{sufijo}"
        pagina.locator('#tipos-catalog-form input[required]').fill(nombre_switch)
        pagina.screenshot(path=str(salida / "06_switch_24.png"), full_page=True)
        pagina.get_by_role("button", name="Guardar Plantilla").click()
        pagina.wait_for_timeout(1500)

        tipos_sw = api("GET", f"/api/tipos/switches?proyecto_id={args.proyecto}").get("data") or []
        switch = next((t for t in tipos_sw if t.get("nombre_id") == nombre_switch), None)
        if not switch:
            fallos.append("No se guardó el switch 24")
        else:
            creados.append(switch["id"])
            props = switch.get("propiedades") or {}
            if int(props.get("puertos") or 0) != 24:
                fallos.append(f"Switch puertos esperados 24, hay {props.get('puertos')}")
            if props.get("preset_switch") != "sw_24":
                fallos.append(f"preset_switch no guardado: {props.get('preset_switch')}")
            notas.append(f"Switch #{switch['id']} guardado con {props.get('puertos')} puertos")

        # ── OLT manual (sin preset) ────────────────────────────────────
        pagina.evaluate("() => { try { window.__e2eApp.tipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(600)
        abrir_categoria("olt")
        pagina.get_by_role("button", name="Nuevo OLT").click()
        pagina.wait_for_timeout(600)
        nombre_manual = f"MANUAL-E2E-{sufijo}"
        pagina.locator('#tipos-catalog-form input[required]').fill(nombre_manual)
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
    print(f"\nOK: presets OLT/ODF/Cable/Splitter/Switch verificados. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
