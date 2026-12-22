"""Verifica en el navegador que el satélite no pida teselas Esri ausentes.

En Táchira, Esri World Imagery solo tiene imagen nativa hasta z18; a z19+
devuelve la tesela "Map data not yet available". El source `satellite` debe
limitar su `maxzoom` a 18 para que MapLibre haga overzoom de la tesela z18 en
lugar de solicitar niveles inexistentes, incluso si el usuario acerca a z21.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

RE_TESELA = re.compile(r"[?&]z=(\d+)")


def _login(pagina, url: str, usuario: str, password: str) -> None:
    pagina.goto(url, wait_until="domcontentloaded")
    pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
    pagina.fill('input[autocomplete="username"]', usuario)
    pagina.fill('input[autocomplete="current-password"]', password)
    pagina.click('button[type="submit"]')
    pagina.wait_for_selector("#auth-user-mount", timeout=30000)
    pagina.wait_for_function(
        "() => window.map && window.map.isStyleLoaded && window.map.isStyleLoaded()"
        " && !!window.map.getLayer('satellite-tiles')",
        timeout=30000,
    )
    pagina.wait_for_timeout(2500)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8071/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/zoom_satelite")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()

        consola: list[str] = []
        pageerrors: list[str] = []
        teselas: list[tuple[int, str]] = []
        pagina.on(
            "console",
            lambda m: consola.append(m.text) if m.type == "error" else None,
        )
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))

        def registrar_solicitud(req) -> None:
            if "mt1.google.com/vt" not in req.url and "mt0.google.com/vt" not in req.url and "mt2.google.com/vt" not in req.url and "mt3.google.com/vt" not in req.url:
                return
            match = RE_TESELA.search(req.url)
            if match:
                teselas.append((int(match.group(1)), req.url))

        pagina.on("request", registrar_solicitud)

        _login(pagina, args.url, args.username, args.password)
        pagina.evaluate("() => { if (typeof window.setBasemap === 'function') window.setBasemap('satellite'); }")
        pagina.wait_for_timeout(1200)
        # Los 401 de la pantalla de acceso previa al login no son del mapa.
        consola.clear()
        pageerrors.clear()

        estado = pagina.evaluate(
            """() => ({
              mapMaxZoom: window.map.getMaxZoom(),
              sourceMaxZoom: window.map.getStyle().sources.satellite.maxzoom,
              zoomInicial: window.map.getZoom(),
              sateliteVisible: window.map.getLayoutProperty('satellite-tiles', 'visibility')
            })"""
        )
        notas.append(f"Estado inicial: {estado}")
        if estado["sourceMaxZoom"] != 19:
            fallos.append(
                f"El source satellite debe tener maxzoom 19; tiene {estado['sourceMaxZoom']}"
            )
        if estado["mapMaxZoom"] < 19:
            fallos.append(f"maxZoom del mapa demasiado bajo: {estado['mapMaxZoom']}")

        teselas.clear()
        # Centros desplazados dentro de Táchira para forzar teselas nuevas
        # fuera de la vista inicial ya cacheada.
        for zoom, centro in ((19.5, [-72.24, 7.77]), (21, [-72.21, 7.76])):
            pagina.evaluate(
                "([lng, lat, z]) => window.map.jumpTo({center: [lng, lat], zoom: z})",
                [centro[0], centro[1], zoom],
            )
            pagina.wait_for_timeout(3000)
            actual = pagina.evaluate("() => window.map.getZoom()")
            notas.append(f"Zoom solicitado {zoom}, zoom real {actual}")
            if abs(actual - zoom) > 1e-6:
                fallos.append(f"El mapa no alcanzó el zoom {zoom} (quedó en {actual})")

        niveles = sorted({z for z, _ in teselas})
        notas.append(f"Niveles de tesela Google solicitados: {niveles} ({len(teselas)} teselas)")
        if not teselas:
            fallos.append("No se observaron solicitudes de teselas Google al hacer zoom")
        altos = [(z, u) for z, u in teselas if z > 19]
        if altos:
            fallos.append(
                f"Se solicitaron {len(altos)} teselas Google por encima de z19: "
                f"{[u for _, u in altos[:3]]}"
            )

        captura = salida / "zoom_satelite_z21.png"
        pagina.screenshot(path=str(captura))

        if consola:
            fallos.extend(f"console.error: {t}" for t in consola[:5])
        if pageerrors:
            fallos.extend(f"pageerror: {t}" for t in pageerrors[:5])

        navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: zoom alto con overzoom z19, sin teselas Google ausentes ni errores.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
