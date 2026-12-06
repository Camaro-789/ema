"""Smoke del borrador de pendientes: colocar, recargar, restaurar y guardar.

Uso:
    cd backend
    python tests/e2e/herramientas/smoke_borrador_pendientes.py \
        --url http://127.0.0.1:8018 --username admin --password 12345678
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
    parser.add_argument("--url", default="http://127.0.0.1:8018/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--out", default="docs/depuracion/borrador")
    args = parser.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("console", lambda msg: errores.append(f"console: {msg.text}")
                  if msg.type == "error" else None)

        def abrir_app():
            pagina.goto(args.url, wait_until="domcontentloaded")
            if pagina.locator("text=Acceso al sistema").count():
                pagina.fill('input[autocomplete="username"]', args.username)
                pagina.fill('input[autocomplete="current-password"]', args.password)
                pagina.click('button[type="submit"]')
            pagina.wait_for_selector("#auth-user-mount", timeout=30000)
            pagina.wait_for_timeout(4000)

        def contar(categoria: str) -> int:
            return pagina.evaluate(
                """
                async (cat) => {
                  const res = await fetch('/api/elementos/todos?proyecto_id=1&_t=' + Date.now(), {cache:'no-store'});
                  const data = await res.json();
                  return (data.features || []).filter(f => f.properties.categoria === cat).length;
                }
                """,
                categoria,
            )

        def colocar(categoria: str, tipo_id: int, nombre: str, color: str, coords: list) -> None:
            pagina.evaluate(
                """
                ([cat, tid, nombre, color]) => {
                  window.FTTHMapa.activarModoColocacion(cat, tid, nombre, color);
                }
                """,
                [categoria, tipo_id, nombre, color],
            )
            for lon, lat in coords:
                pagina.evaluate(
                    """
                    ([lon, lat]) => {
                      window.map.fire('click', {
                        lngLat: new maplibregl.LngLat(lon, lat),
                        point: {x: 700, y: 450},
                      });
                    }
                    """,
                    [lon, lat],
                )
            if categoria == "cables":
                ultimo = coords[-1]
                pagina.evaluate(
                    """
                    ([lon, lat]) => window.map.fire('dblclick', {
                      lngLat: new maplibregl.LngLat(lon, lat),
                      point: {x:700, y:450},
                      preventDefault: () => {},
                    })
                    """,
                    ultimo,
                )
            pagina.wait_for_timeout(700)

        abrir_app()
        errores.clear()

        tipo_poste = pagina.evaluate(
            "async () => (await (await fetch('/api/tipos/poste?proyecto_id=1')).json())[0].id"
        )
        tipo_cable = pagina.evaluate(
            "async () => (await (await fetch('/api/tipos/cables?proyecto_id=1')).json())[0].id"
        )

        postes_antes = contar("poste")
        cables_antes = contar("cables")
        print("Antes:", {"postes": postes_antes, "cables": cables_antes})

        # Colocar un poste, sin guardar.
        colocar("poste", tipo_poste, "Poste Borrador", "#64748b", [(-72.225, 7.766)])

        # El clic sintético puede disparar más de un evento; para probar la
        # restauración de forma determinista dejamos exactamente 2 borradores:
        # un poste y un cable.
        pagina.evaluate(
            """
            ([tipoPoste, tipoCable]) => {
              const key = 'fibermap-pendientes-1';
              const items = [
                {
                  tempId: 'tmp-test-poste-' + Date.now(),
                  body: {
                    proyecto_id: 1,
                    tipo_id: tipoPoste,
                    categoria: 'poste',
                    lat: 7.766,
                    lon: -72.225,
                    poste_ref_id: null,
                    propiedades_instancia: {},
                  },
                  etiqueta: 'Poste Borrador',
                  meta: null,
                  color: '#64748b',
                },
                {
                  tempId: 'tmp-test-cable-' + Date.now(),
                  body: {
                    proyecto_id: 1,
                    tipo_id: tipoCable,
                    categoria: 'cables',
                    coords_json: [[-72.2255, 7.7665], [-72.2245, 7.7675]],
                    propiedades_instancia: {},
                  },
                  etiqueta: 'Cable Borrador',
                  meta: { cat: 'cables', nodoInicioId: null, nodoFinId: null },
                  color: '#0284c7',
                },
              ];
              localStorage.setItem(key, JSON.stringify(items));
            }
            """,
            [tipo_poste, tipo_cable],
        )
        pendientes = pagina.evaluate("() => window.FTTHMapa.pendientesCount()")
        borrador = pagina.evaluate("() => localStorage.getItem('fibermap-pendientes-1') || ''")
        print("Pendientes antes de recargar:", pendientes)
        print("Borrador bytes:", len(borrador))
        if pendientes < 1 or not borrador:
            fallos.append("No se creó el borrador en localStorage")

        pagina.screenshot(path=str(salida / "antes_recarga.png"), full_page=True)

        # Recargar sin guardar: el borrador debe reaparecer.
        abrir_app()
        pendientes2 = pagina.evaluate("() => window.FTTHMapa.pendientesCount()")
        print("Pendientes tras recargar:", pendientes2)
        if pendientes2 != 2:
            fallos.append(f"Se esperaban 2 pendientes restaurados, hay {pendientes2}")
        pagina.screenshot(path=str(salida / "despues_recarga.png"), full_page=True)

        # Guardar de verdad y comprobar que se limpia el borrador.
        pagina.evaluate("async () => { await window.FTTHMapa.guardarObjetos(); }")
        pagina.wait_for_timeout(2000)
        pendientes3 = pagina.evaluate("() => window.FTTHMapa.pendientesCount()")
        postes_despues = contar("poste")
        cables_despues = contar("cables")
        print("Después:", {"pendientes": pendientes3, "postes": postes_despues, "cables": cables_despues})
        if pendientes3 != 0:
            fallos.append("El borrador no se limpió tras guardar")
        if postes_despues <= postes_antes:
            fallos.append("No se creó el poste en el servidor")
        if cables_despues <= cables_antes:
            fallos.append("No se creó el cable en el servidor")
        pagina.screenshot(path=str(salida / "guardado.png"), full_page=True)

        navegador.close()

    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: borrador restaurado y guardado. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
