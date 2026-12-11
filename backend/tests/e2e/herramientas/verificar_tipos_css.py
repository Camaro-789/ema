"""Smoke: catálogo de tipos (isla React) y toast global tras retirar tipos-pro.css."""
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
    ap.add_argument("--url", default="http://127.0.0.1:8028/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/tipos_css")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []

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

        pagina.evaluate("() => window.FTTHTipos.abrirTipo('poste')")
        pagina.wait_for_timeout(1500)
        texto = pagina.evaluate(
            "() => (document.querySelector('#shadcn-islands-root')?.innerText || '')"
        )
        if "catálogo de tipos" not in texto.lower():
            fallos.append("La isla del catálogo de tipos no abrió")
        if "poste" not in texto.lower():
            fallos.append("No se ve la categoría Poste en la isla")
        pagina.screenshot(path=str(salida / "01_tipos.png"), full_page=True)

        pagina.evaluate("() => { try { window.FTTHTipos.closeModal(); } catch(_) {} }")
        pagina.wait_for_timeout(500)

        # Toast global (sus estilos viven aparte del catálogo).
        pagina.evaluate("() => window.FTTHTipos.showToast('Toast de prueba', 'success')")
        pagina.wait_for_timeout(600)
        toast_visible = pagina.evaluate(
            "() => { const t=document.getElementById('toast'); if(!t) return false; const s=getComputedStyle(t); return s.position==='fixed' && s.opacity!=='0'; }"
        )
        if not toast_visible:
            fallos.append("El toast global no quedó visible/estilizado")
        pagina.screenshot(path=str(salida / "02_toast.png"), full_page=True)

        if errores:
            fallos.extend(errores)
        navegador.close()

    if fallos:
        print("ERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"OK: catálogo y toast funcionan. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
