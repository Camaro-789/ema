"""Smoke: verifica que tooltips y modales de caja/manga no muestren HTML crudo ni entidades."""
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
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/check_modales_papel")
    args = ap.parse_args()

    Path(args.out).mkdir(parents=True, exist_ok=True)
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

        def api(method: str, path: str, body=None) -> dict:
            return page.evaluate(
                """async ([m, ruta, b]) => {
                  const opts = { method: m, headers: {} };
                  if (b !== null && b !== undefined) {
                    opts.headers['Content-Type'] = 'application/json';
                    opts.body = JSON.stringify(b);
                  }
                  const r = await fetch(ruta, opts);
                  const d = await r.json().catch(() => ({}));
                  return { ok: r.ok, status: r.status, data: d };
                }""",
                [method, path, body],
            )

        orig = api("GET", "/api/elementos/7")
        orig_extremo_b = ((orig.get("data") or {}).get("properties") or {}).get("extremo_B_id")
        actualizado = False
        try:
            upd = api("PUT", "/api/elementos/7", {"extremo_B_id": 5})
            if upd.get("ok"):
                actualizado = True
            else:
                fallos.append(f"No se pudo enlazar cable #7 a caja #5: {upd}")

            page.evaluate("async () => { await window.__e2eApp.popPapel.abrir(5, {categoria:'cajanap'}); }")
            page.wait_for_selector("#oz-v7-main-win", state="visible", timeout=20000)
            page.wait_for_timeout(1200)

            # 0) Los puertos de hilo deben quedar centrados con la rayita y la fila.
            alineacion = page.evaluate(
                """() => {
                  const rows = [...document.querySelectorAll('#oz-v7-main-win .oz-v6-strand-row')];
                  let maxDiff = 0;
                  let medidos = 0;
                  for (const row of rows) {
                    const port = row.querySelector('.oz-v6-strand-port');
                    const dot = row.querySelector('.oz-v6-dotted');
                    if (!port || !dot) continue;
                    const rr = row.getBoundingClientRect();
                    const pr = port.getBoundingClientRect();
                    const dr = dot.getBoundingClientRect();
                    const rcy = rr.y + rr.height / 2;
                    const pcy = pr.y + pr.height / 2;
                    const dcy = dr.y + dr.height / 2;
                    maxDiff = Math.max(maxDiff, Math.abs(pcy - dcy), Math.abs(pcy - rcy));
                    medidos++;
                  }
                  return { filas: rows.length, medidos, maxDiff };
                }"""
            )
            notas.append(f"alineacion puertos caja/manga: {alineacion}")
            if alineacion["medidos"] == 0:
                fallos.append("No se encontraron filas de hilos con puerto y rayita en caja/manga")
            elif alineacion["maxDiff"] > 0.5:
                fallos.append(
                    f"Puertos de hilo desalineados en caja/manga (maxDiff={alineacion['maxDiff']:.2f}px)"
                )

            # 1) tooltip de hilo (texto plano, sin HTML crudo ni entidades)
            fila = page.locator("#oz-v7-main-win .oz-v6-strand-row").first
            fila.hover()
            page.wait_for_timeout(300)
            tip = page.locator("#oz-v6-tooltip").text_content() or ""
            notas.append(f"tooltip: {tip[:120]!r}")
            if "<" in tip or "&amp;" in tip or "&lt;" in tip:
                fallos.append(f"tooltip muestra HTML/entidad cruda: {tip[:120]!r}")
            if not tip.strip():
                fallos.append("tooltip vacio")

            # Los modales React (ModalShell) se portan a #shadcn-portal-root; la
            # ventana principal de Caja/Manga también es role="dialog" pero vive
            # en #pop-papel-modal, así que se excluye.
            modal_info = '#shadcn-portal-root [role="dialog"]:not([data-shell])'

            # 2) modal Inicio y Fin de Fibra (ahora ModalShell React)
            page.click('#oz-v7-main-win [data-action="v7-fiber-ends"]')
            page.wait_for_selector(modal_info, timeout=5000)
            dlg = page.locator(modal_info).last
            txt = dlg.inner_text()
            filas = dlg.locator("table tbody tr").count()
            notas.append(f"fiber-ends: filas={filas} texto_inicio={txt[:90]!r}")
            if "<table" in txt or "&lt;" in txt:
                fallos.append("modal Inicio/Fin muestra HTML crudo")
            if filas == 0:
                fallos.append("modal Inicio/Fin sin filas")
            dlg.get_by_role("button", name="Cerrar", exact=True).click()
            page.wait_for_timeout(250)

            # 3) modal Cálculo de Potencia (ahora ModalShell React)
            page.click('#oz-v7-main-win [data-action="v7-calc-power"]')
            page.wait_for_selector(modal_info, timeout=15000)
            page.wait_for_timeout(800)
            dlg = page.locator(modal_info).last
            txt = dlg.inner_text()
            filas = dlg.locator("table tbody tr").count()
            notas.append(f"power: filas={filas} texto_inicio={txt[:90]!r}")
            if "<div" in txt or "<table" in txt or "&lt;" in txt:
                fallos.append("modal Potencia muestra HTML crudo")
            if filas == 0:
                fallos.append("modal Potencia sin filas")
            dlg.get_by_role("button", name="Cerrar", exact=True).click()
            page.wait_for_timeout(250)

            # 4) vecinos del nodo (diag-izquierda)
            page.on("dialog", lambda d: d.dismiss())
            page.click('#oz-v7-main-win [data-action="v7-diag-left"]')
            page.wait_for_timeout(2500)
            if page.locator(modal_info).count():
                dlg = page.locator(modal_info).last
                txt = dlg.inner_text()
                btns = dlg.locator("[data-open-neighbor]").count()
                notas.append(f"diag-left: modal botones={btns} texto={txt[:80]!r}")
                if "<button" in txt or "&lt;" in txt:
                    fallos.append("modal navegacion muestra HTML crudo")
                if btns == 0:
                    fallos.append("modal navegacion sin botones")
            else:
                notas.append("diag-left: abrio vecino directo (1 vecino) o sin dialogo")
        finally:
            try:
                page.evaluate("() => { try { window.__e2eApp.popPapel.cerrar(); } catch(_) {} }")
            except Exception:
                pass
            if actualizado and orig_extremo_b is not None:
                api("PUT", "/api/elementos/7", {"extremo_B_id": orig_extremo_b})
            if errores:
                fallos.extend(errores)
            nav.close()

    print("Notas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("FALLOS:")
        for f in fallos:
            print(" -", f)
        return 1
    print("OK: modales y tooltips renderizan sin HTML crudo")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
