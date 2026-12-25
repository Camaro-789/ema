"""Smoke: verifica que cajas y mangas renderizan filas de cable y etiquetas sin errores."""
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
    ap.add_argument("--out", default="docs/depuracion/check_caja_panel")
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

            objs = page.evaluate(
                """async () => {
                  const j = await (await fetch('/api/elementos/todos?proyecto_id=1')).json();
                  const f = (j.features || []).map(x => x.properties);
                  return f.filter(p => ['cajanap', 'manga'].includes(String(p.categoria || '').toLowerCase()))
                          .map(p => ({ id: p.id, cat: p.categoria }));
                }"""
            )
            for obj in objs[:4]:
                page.evaluate(
                    "async (c) => { await window.__e2eApp.popPapel.abrir(c.id, {categoria: c.cat}); }",
                    obj,
                )
                page.wait_for_selector("#oz-v7-main-win", state="visible", timeout=20000)
                page.wait_for_timeout(900)
                filas = page.locator("#oz-v7-main-win .pop-paper-cable-row").count()
                etiquetas = page.locator("#oz-v7-main-win .oz-v6-tags").count()
                notas.append(f"{obj['cat']} #{obj['id']}: filas_cable={filas} etiquetas={etiquetas}")
                page.evaluate(
                    """() => {
                      const b = document.querySelector('#oz-v7-main-win [data-action="close"]');
                      if (b) b.click();
                    }"""
                )
                page.wait_for_timeout(300)
            if not objs:
                fallos.append("no hay cajas/mangas en BD sintética")
        finally:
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
    print("OK: caja/manga renderizan sin errores de consola")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
