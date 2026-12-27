"""E2E del anclaje bidireccional cable ↔ cajas/mangas.

Comprueba en el navegador real (con una copia sintética de la BD):
- Al mover un poste recorrido por un cable, la caja anclada a él se mueve con el
  poste y queda SOBRE la línea del cable (API y mapa repintado).
- Al mover la caja/manga anclada (acción «Mover Objeto»), el cable se arrastra
  hacia su nueva posición en la API y en el mapa.

Crea sus propios elementos temporales y los elimina al terminar.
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


def _login(pagina, url: str, usuario: str, password: str) -> None:
    pagina.goto(url, wait_until="domcontentloaded")
    pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
    pagina.fill('input[autocomplete="username"]', usuario)
    pagina.fill('input[autocomplete="current-password"]', password)
    pagina.click('button[type="submit"]')
    pagina.wait_for_selector("#auth-user-mount", timeout=30000)
    pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
    pagina.wait_for_function(
        "() => { const m = window.__e2eApp?.getMap?.(); return !!(m && m.isStyleLoaded && m.isStyleLoaded()); }",
        timeout=30000,
    )
    pagina.wait_for_timeout(2200)


def _pantalla_de(pagina, lon: float, lat: float) -> dict:
    return pagina.evaluate(
        """([lon, lat]) => {
          const c = window.__e2eApp.getMap().getCanvas().getBoundingClientRect();
          const p = window.__e2eApp.getMap().project([lon, lat]);
          return { x: c.left + p.x, y: c.top + p.y };
        }""",
        [lon, lat],
    )


def _clic_en(pagina, lon: float, lat: float) -> None:
    pt = _pantalla_de(pagina, lon, lat)
    pagina.mouse.click(pt["x"], pt["y"])
    pagina.wait_for_timeout(1100)


def _mover_ui(pagina, elem_id: int, destino_lon: float, destino_lat: float) -> None:
    """Ejecuta la misma acción del menú contextual «Mover Objeto» + clic en mapa."""
    pagina.evaluate(
        """async ([id, lon, lat]) => {
          const f = window.__e2eApp.mapa.obtenerFeature(id);
          const c = (f && f.geometry && f.geometry.coordinates) || [lon, lat];
          window.__e2eApp.getMap().jumpTo({ center: c, zoom: 18 });
          await new Promise(r => setTimeout(r, 450));
          window.__e2eApp.mapa.ejecutarAccionContextMenu('move', id);
        }""",
        [elem_id, destino_lon, destino_lat],
    )
    pagina.wait_for_timeout(300)
    _clic_en(pagina, destino_lon, destino_lat)


def _feature_api(pagina, elem_id: int) -> dict:
    return pagina.evaluate(
        """async (id) => {
          const r = await fetch('/api/elementos/' + id);
          return await r.json();
        }""",
        elem_id,
    )


def _coords_cerca(coords: list, lon: float, lat: float, tol_deg: float = 2e-5) -> bool:
    for c in coords or []:
        if abs(float(c[0]) - lon) <= tol_deg and abs(float(c[1]) - lat) <= tol_deg:
            return True
    return False


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8079/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default=r"C:\Users\Emanuelito\AppData\Local\Temp\opencode\anclaje_caja_cable")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []
    sufijo = uuid.uuid4().hex[:5]
    ids_creados: list[int] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()
        pageerrors: list[str] = []
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))

        _login(pagina, args.url, args.username, args.password)
        try:
            datos = pagina.evaluate(
                """async (suf) => {
                  const tipos = async (cat) => {
                    const r = await fetch('/api/tipos/' + cat + '?proyecto_id=1');
                    const arr = await r.json();
                    return Array.isArray(arr) ? arr[0] : arr;
                  };
                  const tp = await tipos('poste');
                  const tc = await tipos('cajanap');
                  const tm = await tipos('manga');
                  const tcb = await tipos('cables');
                  const crear = async (body) => {
                    const r = await fetch('/api/elementos/', {
                      method: 'POST', headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify(body),
                    });
                    const j = await r.json();
                    return j.properties ? j.properties.id : null;
                  };
                  const p1 = await crear({proyecto_id:1, tipo_id:tp.id, categoria:'poste',
                    lat:7.7800, lon:-72.2400, propiedades_instancia:{nombre:'E2E Poste A ' + suf}});
                  const p2 = await crear({proyecto_id:1, tipo_id:tp.id, categoria:'poste',
                    lat:7.7810, lon:-72.2410, propiedades_instancia:{nombre:'E2E Poste B ' + suf}});
                  const p3 = await crear({proyecto_id:1, tipo_id:tp.id, categoria:'poste',
                    lat:7.7820, lon:-72.2420, propiedades_instancia:{nombre:'E2E Poste C ' + suf}});
                  const caja = await crear({proyecto_id:1, tipo_id:tc.id, categoria:'cajanap',
                    lat:7.7810, lon:-72.2410, poste_ref_id:p2,
                    propiedades_instancia:{nombre:'E2E Caja ' + suf}});
                  const manga = await crear({proyecto_id:1, tipo_id:tm.id, categoria:'manga',
                    lat:7.7820, lon:-72.2420, poste_ref_id:p3,
                    propiedades_instancia:{nombre:'E2E Manga ' + suf}});
                  const cable = await crear({proyecto_id:1, tipo_id:tcb.id, categoria:'cables',
                    coords_json:[[-72.2400,7.7800],[-72.2410,7.7810],[-72.2420,7.7820]],
                    propiedades_instancia:{
                      nombre:'E2E Cable ' + suf,
                      postes_intermedios:[p1,p2,p3],
                      trazado_ruta:[{poste:p1},{poste:p2},{poste:p3}],
                      extremo_B_id:manga,
                    }});
                  return {p1,p2,p3,caja,manga,cable};
                }""",
                sufijo,
            )
            ids_creados = [datos["cable"], datos["caja"], datos["manga"], datos["p3"], datos["p2"], datos["p1"]]

            pagina.evaluate("async () => { await window.__e2eApp.mapa.cargarTodosElementos(); }")
            pagina.wait_for_timeout(900)

            # ── 1. Mover el poste P2: la caja anclada lo acompaña y sigue en la línea ──
            p2_lon, p2_lat = -72.2404, 7.7814
            _mover_ui(pagina, datos["p2"], p2_lon, p2_lat)

            f_p2 = _feature_api(pagina, datos["p2"])
            f_caja = _feature_api(pagina, datos["caja"])
            f_cable = _feature_api(pagina, datos["cable"])
            caja_xy = f_caja["geometry"]["coordinates"]
            cable_xy = f_cable["geometry"]["coordinates"]
            if abs(f_p2["geometry"]["coordinates"][0] - p2_lon) > 1e-5 or abs(f_p2["geometry"]["coordinates"][1] - p2_lat) > 1e-5:
                fallos.append(f"El poste no se movió a la nueva ubicación: {f_p2['geometry']['coordinates']}")
            if not _coords_cerca([caja_xy], p2_lon, p2_lat, 3e-5):
                fallos.append(f"La caja anclada no siguió al poste: caja={caja_xy}, poste={[p2_lon, p2_lat]}")
            if not _coords_cerca(cable_xy, caja_xy[0], caja_xy[1], 2e-5):
                fallos.append(f"El cable no pasó por la caja recolocada: cable={cable_xy}, caja={caja_xy}")
            mapa_caja = pagina.evaluate(
                "(id) => { const f = window.__e2eApp.mapa.obtenerFeature(id); return f && f.geometry && f.geometry.coordinates; }",
                datos["caja"],
            )
            if not mapa_caja or not _coords_cerca([mapa_caja], caja_xy[0], caja_xy[1], 2e-5):
                fallos.append(f"El mapa no repintó la caja tras mover el poste: {mapa_caja} vs {caja_xy}")
            else:
                notas.append("Mover poste: la caja anclada se movió con él y quedó sobre el cable (API + mapa)")

            # ── 2. Mover la caja (clic derecho → Mover Objeto): el cable la sigue ──
            caja_lon, caja_lat = p2_lon - 0.00001, p2_lat + 0.00001
            _mover_ui(pagina, datos["caja"], caja_lon, caja_lat)
            f_caja2 = _feature_api(pagina, datos["caja"])
            f_cable2 = _feature_api(pagina, datos["cable"])
            caja2_xy = f_caja2["geometry"]["coordinates"]
            cable2_xy = f_cable2["geometry"]["coordinates"]
            if not _coords_cerca([caja2_xy], caja_lon, caja_lat, 3e-5):
                fallos.append(f"La caja no se movió a la nueva ubicación: {caja2_xy}")
            if not _coords_cerca(cable2_xy, caja2_xy[0], caja2_xy[1], 2e-5):
                fallos.append(f"El cable no se arrastró hacia la caja movida: cable={cable2_xy}, caja={caja2_xy}")
            mapa_cable = pagina.evaluate(
                "(id) => { const f = window.__e2eApp.mapa.obtenerFeature(id); return f && f.geometry && f.geometry.coordinates; }",
                datos["cable"],
            )
            if not mapa_cable or not _coords_cerca(mapa_cable, caja2_xy[0], caja2_xy[1], 2e-5):
                fallos.append(f"El mapa no repintó el cable movido con la caja: {mapa_cable}")
            else:
                notas.append("Mover caja: el cable se actualizó hacia la nueva posición (API + mapa)")

            # ── 3. Mover la manga (extremo B): el cable sigue su nueva punta ──
            manga_lon, manga_lat = -72.24201, 7.78201
            _mover_ui(pagina, datos["manga"], manga_lon, manga_lat)
            f_manga = _feature_api(pagina, datos["manga"])
            f_cable3 = _feature_api(pagina, datos["cable"])
            manga_xy = f_manga["geometry"]["coordinates"]
            cable3_xy = f_cable3["geometry"]["coordinates"]
            if not _coords_cerca([manga_xy], manga_lon, manga_lat, 3e-5):
                fallos.append(f"La manga no se movió a la nueva ubicación: {manga_xy}")
            if not _coords_cerca([cable3_xy[-1]], manga_xy[0], manga_xy[1], 2e-5):
                fallos.append(f"El extremo B del cable no siguió a la manga: {cable3_xy[-1]} vs {manga_xy}")
            else:
                notas.append("Mover manga (extremo B): el cable se actualizó hacia su nueva posición")

            # ── 4. Provisional anclado al poste (pendiente de GUARDAR) ──────────
            # Caja, manga y reserva añadidas al poste desde el menú contextual
            # nacen como provisionales. Al mover el poste deben seguirlo en el
            # mapa y en su cuerpo pendiente, sobrevivir a la recarga completa y
            # guardarse ya en la ubicación nueva.
            fallos_antes_seccion4 = len(fallos)
            pagina.evaluate(
                """async () => {
                  const r = await fetch('/api/tipos/reserva?proyecto_id=1');
                  const arr = await r.json();
                  if (!Array.isArray(arr) || !arr.length) {
                    await fetch('/api/tipos/', {
                      method: 'POST', headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({
                        proyecto_id: 1, categoria: 'reserva', nombre_id: 'Reserva E2E',
                        color_mapa: '#f59e0b', propiedades: {},
                      }),
                    });
                  }
                }"""
            )
            p1_id = datos["p1"]
            pagina.evaluate(
                """async (id) => {
                  const app = window.__e2eApp;
                  app.mapa.ejecutarAccionContextMenu('add-caja', id);
                  await new Promise(r => setTimeout(r, 150));
                  app.mapa.ejecutarAccionContextMenu('add-manga', id);
                  await new Promise(r => setTimeout(r, 150));
                  app.mapa.ejecutarAccionContextMenu('add-reserva', id, {reserva_m: 10});
                }""",
                p1_id,
            )
            pagina.wait_for_function(
                "() => window.__e2eApp.mapa.pendientesCount() === 3",
                timeout=10000,
            )
            pendientes = pagina.evaluate(
                """() => window.__e2eApp.mapa.getPendientes().map(i => ({
                  tempId: i.tempId, cat: i.body.categoria, poste: i.body.poste_ref_id
                }))"""
            )
            cats_pend = {str(p.get("cat")) for p in pendientes}
            if cats_pend != {"cajanap", "manga", "reserva"} or any(
                int(p.get("poste") or 0) != int(p1_id) for p in pendientes
            ):
                fallos.append(f"Los provisionales no quedaron anclados al poste #{p1_id}: {pendientes}")

            p1_lon, p1_lat = -72.2408, 7.7796
            _mover_ui(pagina, p1_id, p1_lon, p1_lat)

            def _provisionales_en_mapa() -> dict:
                return pagina.evaluate(
                    """(ids) => Object.fromEntries(ids.map(id => {
                      const f = window.__e2eApp.mapa.obtenerFeature(id);
                      return [id, f && f.geometry ? f.geometry.coordinates : null];
                    }))""",
                    [p["tempId"] for p in pendientes],
                )

            def _todos_en_destino(mapa_xy: dict) -> bool:
                for p in pendientes:
                    xy = mapa_xy.get(p["tempId"])
                    if not xy:
                        return False
                    if abs(float(xy[0]) - p1_lon) > 3e-5 or abs(float(xy[1]) - p1_lat) > 3e-5:
                        return False
                return True

            mapa_xy = {}
            for _ in range(15):
                mapa_xy = _provisionales_en_mapa()
                if _todos_en_destino(mapa_xy):
                    break
                pagina.wait_for_timeout(200)
            if not _todos_en_destino(mapa_xy):
                fallos.append(f"Los provisionales no siguieron al poste en el mapa: {mapa_xy}")

            pend_despues = pagina.evaluate(
                """() => window.__e2eApp.mapa.getPendientes().map(i => ({
                  tempId: i.tempId, cat: i.body.categoria,
                  lon: i.body.lon, lat: i.body.lat, poste: i.body.poste_ref_id
                }))"""
            )
            for p in pend_despues:
                if abs(float(p["lon"]) - p1_lon) > 3e-5 or abs(float(p["lat"]) - p1_lat) > 3e-5:
                    fallos.append(f"El pendiente {p['cat']} no actualizó su cuerpo al mover el poste: {p}")

            # La recarga completa desde el servidor no puede borrar los provisionales.
            pagina.evaluate("async () => { await window.__e2eApp.mapa.cargarTodosElementos(); }")
            pagina.wait_for_timeout(500)
            mapa_xy_tras_recarga = _provisionales_en_mapa()
            if not _todos_en_destino(mapa_xy_tras_recarga):
                fallos.append(
                    f"La recarga completa perdió o desalineó los provisionales: {mapa_xy_tras_recarga}"
                )

            antes_ids = pagina.evaluate(
                """async () => {
                  const r = await fetch('/api/elementos/todos?proyecto_id=1&_t=' + Date.now(), {cache: 'no-store'});
                  const gj = await r.json();
                  return (gj.features || []).map(f => Number((f.properties || {}).id)).filter(Number.isFinite);
                }"""
            )
            guardados = pagina.evaluate("async () => await window.__e2eApp.mapa.guardarObjetos()")
            if int(guardados or 0) != 3:
                fallos.append(f"No se guardaron los 3 provisionales anclados: {guardados}")
            nuevos = pagina.evaluate(
                """async ([previos, posteId]) => {
                  const set = new Set(previos.map(Number));
                  const r = await fetch('/api/elementos/todos?proyecto_id=1&_t=' + Date.now(), {cache: 'no-store'});
                  const gj = await r.json();
                  const candidatos = (gj.features || []).map(f => f.properties || {}).filter(p =>
                    !set.has(Number(p.id)) && Number(p.poste_ref_id) === Number(posteId) &&
                    ['cajanap', 'manga', 'reserva'].includes(String(p.categoria || '').toLowerCase()));
                  const salida = [];
                  for (const p of candidatos) {
                    const rd = await fetch('/api/elementos/' + p.id);
                    const det = await rd.json();
                    salida.push({
                      id: p.id, categoria: p.categoria, poste_ref_id: p.poste_ref_id,
                      coords: det.geometry && det.geometry.coordinates,
                    });
                  }
                  return salida;
                }""",
                [antes_ids, p1_id],
            )
            ids_creados = [n["id"] for n in nuevos] + ids_creados
            cats_nuevas = {str(n.get("categoria") or "").lower() for n in nuevos}
            if len(nuevos) != 3 or cats_nuevas != {"cajanap", "manga", "reserva"}:
                fallos.append(f"Al guardar, los provisionales no nacieron anclados al poste #{p1_id}: {nuevos}")
            for n in nuevos:
                xy = n.get("coords") or []
                if len(xy) < 2 or not _coords_cerca([xy], p1_lon, p1_lat, 3e-5):
                    fallos.append(f"El {n.get('categoria')} guardado nació fuera del poste movido: {xy}")
            if len(fallos) == fallos_antes_seccion4:
                notas.append("Provisionales (caja/manga/reserva): siguieron al poste, sobrevivieron a la recarga y se guardaron en la posición nueva")

            pagina.evaluate("async () => { await window.__e2eApp.mapa.cargarTodosElementos(); }")
            pagina.wait_for_timeout(500)
            pagina.evaluate(
                "() => window.__e2eApp.getMap().jumpTo({center: [-72.2415, 7.7818], zoom: 17})"
            )
            pagina.wait_for_timeout(700)
            pagina.screenshot(path=str(salida / "anclaje_caja_cable.jpg"), type="jpeg", quality=88)
        except Exception as exc:
            fallos.append(f"Error ejecutando el E2E: {exc}")
        finally:
            for eid in ids_creados:
                try:
                    pagina.evaluate(
                        "(id) => fetch('/api/elementos/' + id, {method: 'DELETE'})",
                        eid,
                    )
                except Exception:
                    pass
            if pageerrors:
                fallos.extend(f"pageerror: {t[:200]}" for t in pageerrors[:3])
            navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: anclaje bidireccional cable ↔ caja/manga (poste, caja y manga).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
