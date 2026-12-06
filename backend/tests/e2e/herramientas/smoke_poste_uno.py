"""Verifica que una colocación crea UN poste, no varios por clic adicional.

Uso:
    cd backend
    python tests/e2e/herramientas/smoke_poste_uno.py \
        --url http://127.0.0.1:8020 --username admin --password 12345678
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
    parser.add_argument("--url", default="http://127.0.0.1:8020/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--out", default="docs/depuracion/poste_uno")
    args = parser.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("console", lambda msg: errores.append(f"console: {msg.text}")
                  if msg.type == "error" else None)

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.wait_for_timeout(4000)
        errores.clear()

        tipo = pagina.evaluate(
            "async () => (await (await fetch('/api/tipos/poste?proyecto_id=1')).json())[0].id"
        )
        antes = pagina.evaluate(
            """
            async () => {
              const r = await fetch('/api/elementos/todos?proyecto_id=1&_t=' + Date.now(), {cache:'no-store'});
              const d = await r.json();
              return (d.features || []).filter(f => f.properties.categoria === 'poste').length;
            }
            """
        )

        def clic() -> None:
            pagina.evaluate(
                """
                () => window.map.fire('click', {
                  lngLat: new maplibregl.LngLat(-72.225, 7.766),
                  point: {x:700, y:450},
                })
                """
            )
            pagina.wait_for_timeout(500)

        pagina.evaluate(
            """
            (tid) => window.FTTHMapa.activarModoColocacion('poste', tid, 'Poste UNO', '#64748b')
            """,
            tipo,
        )
        clic()
        clic()
        pendientes = pagina.evaluate("() => window.FTTHMapa.pendientesCount()")
        print("Pendientes tras dos clics:", pendientes)
        if pendientes != 1:
            fallos.append(f"Se esperaban 1 pendiente, hay {pendientes}")

        pagina.evaluate("async () => { await window.FTTHMapa.guardarObjetos(); }")
        pagina.wait_for_timeout(1500)
        despues = pagina.evaluate(
            """
            async () => {
              const r = await fetch('/api/elementos/todos?proyecto_id=1&_t=' + Date.now(), {cache:'no-store'});
              const d = await r.json();
              return (d.features || []).filter(f => f.properties.categoria === 'poste').length;
            }
            """
        )
        print("Postes:", antes, "→", despues)
        if despues != antes + 1:
            fallos.append(f"Se esperaban {antes + 1} postes en servidor, hay {despues}")

        # Ilimitado explícito sigue funcionando si se elige.
        pagina.evaluate("() => window.FTTHMapa.setModoSimple(false)")
        pagina.evaluate(
            "(tid) => window.FTTHMapa.activarModoColocacion('poste', tid, 'Poste ilimitado', '#64748b')",
            tipo,
        )
        clic()
        clic()
        pendientes_ilimitado = pagina.evaluate("() => window.FTTHMapa.pendientesCount()")
        print("Ilimitado explícito tras dos clics:", pendientes_ilimitado)
        if pendientes_ilimitado != 2:
            fallos.append(f"Ilimitado explícito debería dar 2, dio {pendientes_ilimitado}")

        navegador.close()

    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: una colocación = un poste. Capturas en {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
