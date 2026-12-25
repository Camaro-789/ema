"""Smoke: linterna, tooltips estructurados y cabecera de trazabilidad en el armario.

Verifica que:
- al hacer hover sobre un puerto `.dport` en el panel dinámico, `.oz-dyn-tooltip.visible`
  muestra texto real sin HTML crudo ni entidades (`&lt;`, `&amp;`);
- al activar la linterna izquierda (`#torchL`) y seleccionar una conexión o puerto
  conectado, la vista de traza (`#hoverTrace`, `#torchWin` o TraceInspector)
  muestra texto limpio sin HTML crudo ni entidades.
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


def _sin_html_crudo(texto: str) -> bool:
    return "<span" not in texto and "<div" not in texto and "&lt;" not in texto and "&amp;" not in texto


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--armario", type=int, default=3)
    ap.add_argument("--out", default="docs/depuracion/armario_linterna")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        nav = p.chromium.launch()
        page = nav.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        page.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))

        page.goto(args.url, wait_until="domcontentloaded")
        page.wait_for_selector("text=Acceso al sistema", timeout=20000)
        page.fill('input[autocomplete="username"]', args.username)
        page.fill('input[autocomplete="current-password"]', args.password)
        page.click('button[type="submit"]')
        page.wait_for_selector("#auth-user-mount", timeout=30000)
        page.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
        page.wait_for_timeout(4000)
        errores.clear()

        page.evaluate("async (id) => { await window.__e2eApp.pop.abrir(id, {categoria:'armario'}); }", args.armario)
        page.wait_for_selector("#popModalV25Native", state="visible", timeout=20000)
        page.wait_for_timeout(2000)

        # 1) Hover sobre un puerto visible en el panel dinámico (tooltip WeakMap)
        puerto = page.locator("#dynWorld .dport").first
        if puerto.count() == 0:
            fallos.append("No se encontraron puertos .dport en #dynWorld")
        else:
            puerto.hover()
            page.wait_for_timeout(300)
            tip_el = page.locator(".oz-dyn-tooltip.visible")
            if tip_el.count():
                tip_txt = (tip_el.first.inner_text() or "").strip()
                notas.append(f"tooltip puerto: {tip_txt[:100]!r}")
                if not tip_txt:
                    fallos.append("Tooltip del armario apareció vacío")
                elif not _sin_html_crudo(tip_txt):
                    fallos.append(f"Tooltip muestra HTML/entidad cruda: {tip_txt[:120]!r}")
            else:
                notas.append("tooltip puerto: no visible en primer .dport (verificar hover)")

        # 2) Activar linterna izquierda (#torchL) y verificar traza al pulsar/hover
        torch_btn = page.locator("#torchL")
        if torch_btn.count() == 0:
            fallos.append("No se encontró el botón #torchL")
        else:
            torch_btn.click()
            page.wait_for_timeout(400)
            notas.append(f"torchL activo={torch_btn.get_attribute('class')}")

            # Intentar disparar trazabilidad sobre un puerto conectado o una conexión SVG
            linked = page.locator("#dynWorld .dport.linked").first
            conn = page.locator("#dynSvg .conn").first
            if linked.count():
                linked.hover()
                page.wait_for_timeout(350)
                linked.click(force=True)
                page.wait_for_timeout(600)
            elif conn.count():
                conn.hover(force=True)
                page.wait_for_timeout(400)
                conn.click(force=True)
                page.wait_for_timeout(600)
            else:
                notas.append("Armario sin conexiones activas para iluminar tramo")

            for sel, label in [
                ("#hoverTrace:not(.hidden)", "hoverTrace"),
                ("#torchWin:not(.hidden)", "torchWin"),
            ]:
                loc = page.locator(sel)
                if loc.count():
                    txt = (loc.first.inner_text() or "").strip()
                    notas.append(f"{label}: {txt[:100]!r}")
                    if not txt:
                        fallos.append(f"{label} apareció vacío")
                    elif not _sin_html_crudo(txt):
                        fallos.append(f"{label} muestra HTML/entidad cruda: {txt[:120]!r}")

            page.screenshot(path=str(salida / "01_linterna.png"), full_page=True)
            # Apagar linterna
            if "on" in (torch_btn.get_attribute("class") or ""):
                torch_btn.click()
                page.wait_for_timeout(200)

        page.evaluate("() => { try { window.__e2eApp.pop.cerrar(); } catch(_) {} }")
        page.wait_for_timeout(300)
        if errores:
            fallos.extend(errores)
        nav.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: linterna y tooltips del armario verificados. Captura en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
