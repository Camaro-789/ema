"""Auditoría funcional en vivo de la Fase A (paridad con OZMap).

Recorre la aplicación real contra una copia de la base, captura evidencias y
genera un informe PASS/FAIL. No toca `backend/tachira_maps.db`.

Uso (desde backend/):
    python tests/e2e/herramientas/auditoria_faseA.py \
        --url http://127.0.0.1:8016/ --username admin --password 12345678 \
        --proyecto 5 --out ../docs/depuracion/auditoria_faseA
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import uuid
from pathlib import Path

from playwright.sync_api import sync_playwright

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


RUIDO = (
    "failed to load resource",
    "net::err",
    "the server responded with a status of 4",
    "tile",
    "maplibre",
    "webgl",
    "devtools",
    "favicon",
    "401",
    "403",
)


def es_ruido(texto: str) -> bool:
    t = (texto or "").lower()
    return any(x in t for x in RUIDO)


class Auditoria:
    def __init__(self, out: Path):
        self.out = out
        self.out.mkdir(parents=True, exist_ok=True)
        self.resultados: list[dict] = []
        self.errores_js: list[str] = []
        self.contador = 0

    def check(self, seccion: str, prueba: str, ok: bool, detalle: str = "") -> bool:
        estado = "PASS" if ok else "FAIL"
        self.resultados.append(
            {"seccion": seccion, "prueba": prueba, "estado": estado, "detalle": detalle}
        )
        print(f"[{estado}] {seccion} · {prueba}" + (f" — {detalle}" if detalle else ""))
        return ok

    def skip(self, seccion: str, prueba: str, detalle: str = "") -> None:
        self.resultados.append(
            {"seccion": seccion, "prueba": prueba, "estado": "SKIP", "detalle": detalle}
        )
        print(f"[SKIP] {seccion} · {prueba}" + (f" — {detalle}" if detalle else ""))

    def nota(self, seccion: str, prueba: str, detalle: str) -> None:
        self.resultados.append(
            {"seccion": seccion, "prueba": prueba, "estado": "NOTA", "detalle": detalle}
        )
        print(f"[NOTA] {seccion} · {prueba} — {detalle}")

    def captura(self, pagina, nombre: str) -> str:
        self.contador += 1
        ruta = self.out / f"{self.contador:02d}_{nombre}.png"
        try:
            pagina.screenshot(path=str(ruta))
        except Exception:
            pass
        return ruta.name

    def recoger_errores(self, seccion: str) -> None:
        for e in self.errores_js:
            if not es_ruido(e):
                self.resultados.append(
                    {"seccion": seccion, "prueba": "error de consola", "estado": "FAIL", "detalle": e}
                )
                print(f"[FAIL] {seccion} · error de consola — {e}")
        self.errores_js.clear()

    def guardar(self) -> None:
        datos = {
            "fecha": time.strftime("%Y-%m-%d %H:%M:%S"),
            "resultados": self.resultados,
        }
        (self.out / "resultados.json").write_text(
            json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        total = len(self.resultados)
        cuenta = {k: sum(1 for r in self.resultados if r["estado"] == k)
                  for k in ("PASS", "FAIL", "SKIP", "NOTA")}
        lineas = [
            "# Auditoría Fase A — resultado en vivo",
            "",
            f"Fecha: {datos['fecha']}",
            "",
            f"Total: {total} · PASS: {cuenta['PASS']} · FAIL: {cuenta['FAIL']} · "
            f"SKIP: {cuenta['SKIP']} · NOTA: {cuenta['NOTA']}",
            "",
            "| Sección | Prueba | Estado | Detalle |",
            "|---|---|:---:|---|",
        ]
        for r in self.resultados:
            detalle = (r["detalle"] or "").replace("|", "\\|").replace("\n", " ")
            lineas.append(
                f"| {r['seccion']} | {r['prueba']} | {r['estado']} | {detalle[:240]} |"
            )
        (self.out / "INFORME.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")

        # Separar regresiones reales de brechas de paridad ya conocidas.
        brechas = [
            r for r in self.resultados
            if r["estado"] == "FAIL"
            and (r["seccion"] == "Brechas" or r["prueba"] == "la importación persiste en la red")
        ]
        fallos = [
            r for r in self.resultados
            if r["estado"] == "FAIL" and r not in brechas
        ]
        extra = ["", "## Fallos de calidad (a corregir)", ""]
        if fallos:
            for r in fallos:
                extra.append(f"- **{r['seccion']} · {r['prueba']}**: {r['detalle'][:300]}")
        else:
            extra.append("- Ninguno: los módulos existentes abrieron y respondieron.")
        extra += ["", "## Brechas de paridad con OZMap (esperadas en Fase A)", ""]
        if brechas:
            for r in brechas:
                extra.append(f"- **{r['seccion']} · {r['prueba']}**: {r['detalle'][:300]}")
        else:
            extra.append("- Ninguna.")
        with (self.out / "INFORME.md").open("a", encoding="utf-8") as fh:
            fh.write("\n".join(extra) + "\n")
        print(f"\nInforme: {self.out / 'INFORME.md'}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8016/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=5)
    ap.add_argument("--out", default="docs/depuracion/auditoria_faseA")
    args = ap.parse_args()

    aud = Auditoria(Path(args.out))
    sufijo = uuid.uuid4().hex[:6]

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        pagina.on("pageerror", lambda exc: aud.errores_js.append(f"pageerror: {exc}"))
        pagina.on(
            "console",
            lambda msg: aud.errores_js.append(f"console: {msg.text}")
            if msg.type == "error"
            else None,
        )
        pagina.on("dialog", lambda d: d.accept())

        def api(method: str, path: str, body=None) -> dict:
            return pagina.evaluate(
                """
                async ([method, path, body]) => {
                  const opts = {method, headers: {}};
                  if (body !== null && body !== undefined) {
                    opts.headers['Content-Type'] = 'application/json';
                    opts.body = JSON.stringify(body);
                  }
                  const res = await fetch(path, opts);
                  const data = await res.json().catch(() => ({}));
                  return {ok: res.ok, status: res.status, data};
                }
                """,
                [method, path, body],
            )

        # ── 1. Sesión y globals ─────────────────────────────────────────────
        seccion = "Sesión"
        try:
            pagina.goto(args.url, wait_until="domcontentloaded")
            pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
            aud.check(seccion, "pantalla de acceso", True)
            pagina.fill('input[autocomplete="username"]', args.username)
            pagina.fill('input[autocomplete="current-password"]', args.password)
            pagina.click('button[type="submit"]')
            pagina.wait_for_selector("#auth-user-mount", timeout=30000)
            pagina.wait_for_timeout(4000)
            aud.check(seccion, "login con credenciales", True)
            aud.errores_js.clear()
        except Exception as exc:
            aud.check(seccion, "login", False, str(exc))
            aud.guardar()
            navegador.close()
            return 1

        globals_ok = pagina.evaluate(
            """() => ({
              mapa: !!window.map,
              FTTHMapa: !!window.FTTHMapa,
              FTTHPopPapel: !!window.FTTHPopPapel,
              FTTHDiagrama: !!window.FTTHDiagrama,
              FTTHFibraInspector: !!window.FTTHFibraInspector,
              FTTHCarpetas: !!window.FTTHCarpetas,
              ShadcnIslands: !!window.ShadcnIslands,
            })"""
        )
        for nombre, ok in globals_ok.items():
            aud.check("Sesión", f"global {nombre}", ok)

        # ── 2. Proyecto y mapa ──────────────────────────────────────────────
        seccion = "Proyecto y mapa"
        try:
            opciones = pagina.evaluate(
                """() => [...document.querySelectorAll('select')].map(s => ({
                  value: s.value,
                  opciones: [...s.options].map(o => ({value:o.value, texto:o.textContent.trim()}))
                }))"""
            )
            sel = next(
                (s for s in opciones if any(
                    o["texto"].lower() == "sasa" for o in s["opciones"]
                )),
                None,
            )
            aud.check(seccion, "selector de proyectos incluye sasa", bool(sel))
            if sel:
                elegido = next(o for o in sel["opciones"] if o["texto"].lower() == "sasa")
                pagina.evaluate(
                    """([valor]) => {
                      const s = [...document.querySelectorAll('select')].find(x =>
                        [...x.options].some(o => o.textContent.trim().toLowerCase() === 'sasa'));
                      if (s) { s.value = valor; s.dispatchEvent(new Event('change', {bubbles:true})); }
                    }""",
                    [elegido["value"]],
                )
                pagina.wait_for_timeout(3500)
            actual = pagina.evaluate("() => ({id: window.currentProjectId, nombre: window.currentProjectName})")
            aud.check(
                seccion,
                "proyecto sasa activo",
                str(actual.get("id")) == str(args.proyecto),
                f"{actual}",
            )
            mapa = pagina.evaluate(
                """() => ({mapa: !!window.map, canvas: !!document.querySelector('.maplibregl-canvas')})"""
            )
            aud.check(seccion, "mapa renderizado", mapa.get("mapa") and mapa.get("canvas"), str(mapa))
            aud.captura(pagina, "mapa_sasa")
        except Exception as exc:
            aud.check(seccion, "proyecto/mapa", False, str(exc))

        # ── 3. Panel de capas ───────────────────────────────────────────────
        seccion = "Capas"
        try:
            pagina.evaluate("() => { if (window.FTTHCarpetas?.togglePanel) window.FTTHCarpetas.togglePanel(); }")
            pagina.wait_for_timeout(1200)
            visible = pagina.evaluate(
                "() => { const p=document.getElementById('folders-panel'); return !!p && !p.classList.contains('hidden'); }"
            )
            aud.check(seccion, "panel de capas abre", visible)
            texto = pagina.evaluate(
                "() => (document.getElementById('folders-tree')?.innerText || '')"
            )
            aud.captura(pagina, "panel_capas")
            if "sin carpeta" in texto.lower():
                aud.check(seccion, "lista elementos sin carpeta", True, f"cuenta visible: {texto.strip()[:80]}")
            elif "no hay carpetas" in texto.lower():
                aud.check(seccion, "estado vacío correcto", True, texto.strip()[:80])
            else:
                aud.nota(seccion, "contenido del panel", texto.strip()[:120])
            pagina.evaluate("() => { const p=document.getElementById('folders-panel'); if(p) p.classList.add('hidden'); }")
            aud.recoger_errores(seccion)
        except Exception as exc:
            aud.check(seccion, "panel de capas", False, str(exc))

        # ── 4. Dashboard ────────────────────────────────────────────────────
        seccion = "Dashboard"
        try:
            pagina.locator('div[title="Dashboard"]').click()
            pagina.wait_for_timeout(2200)
            texto = pagina.evaluate(
                "() => (document.querySelector('#shadcn-islands-root')?.innerText || '')"
            )
            aud.check(seccion, "dashboard abre", "dashboard de infraestructura" in texto.lower(),
                      " ".join(texto.split())[:100])
            aud.captura(pagina, "dashboard")
            if "Postes" in texto:
                aud.check(seccion, "tarjetas de inventario visibles", True)
            else:
                aud.check(seccion, "tarjetas de inventario visibles", False, texto[:160])
            aud.nota(seccion, "resumen", " ".join(texto.split())[:240])
            # Cerrar por el puente: evita ambigüedad con el modal legacy oculto.
            pagina.evaluate("() => { try { window.closeDashboardModal(); } catch(_) {} }")
            pagina.wait_for_timeout(800)
            aud.recoger_errores(seccion)
        except Exception as exc:
            aud.check(seccion, "dashboard", False, str(exc))

        # ── 5. Flujo de postes: 1 clic = 1 poste, borrar → 0 ───────────────
        seccion = "Postes"
        try:
            tipos = api("GET", f"/api/tipos/poste?proyecto_id={args.proyecto}")
            tipo_id = (tipos.get("data") or [{}])[0].get("id")
            aud.check(seccion, "tipo de poste disponible", bool(tipo_id), str(tipo_id))

            def contar_postes() -> list:
                d = api("GET", f"/api/elementos/todos?proyecto_id={args.proyecto}")
                feats = (d.get("data") or {}).get("features", [])
                return [f for f in feats
                        if (f.get("properties") or {}).get("categoria") == "poste"]

            antes = contar_postes()
            aud.check(seccion, "conteo inicial", True, f"{len(antes)} postes")

            pagina.evaluate(
                "(tid) => window.FTTHMapa.activarModoColocacion('poste', tid, 'Poste auditoría', '#64748b')",
                tipo_id,
            )

            def clic() -> None:
                pagina.evaluate(
                    """() => window.map.fire('click', {
                      lngLat: new maplibregl.LngLat(-72.225, 7.766),
                      point: {x:700, y:450},
                    })"""
                )
                pagina.wait_for_timeout(450)

            clic()
            clic()
            pendientes = pagina.evaluate("() => window.FTTHMapa.pendientesCount()")
            aud.check(seccion, "dos clics en modo UNO = 1 pendiente", pendientes == 1, f"{pendientes}")
            pagina.evaluate("async () => { await window.FTTHMapa.guardarObjetos(); }")
            pagina.wait_for_timeout(1800)
            despues = contar_postes()
            aud.check(seccion, "guardado crea 1 poste", len(despues) == len(antes) + 1,
                      f"{len(antes)} → {len(despues)}")
            if despues:
                numero = (despues[-1].get("properties") or {}).get("numero")
                aud.nota(seccion, "numeración del poste nuevo", f"#{numero}")
            aud.captura(pagina, "poste_colocado")

            if despues:
                for f in despues:
                    if f not in antes:
                        api("DELETE", f"/api/elementos/{(f.get('properties') or {}).get('id')}")
            tras_borrar = contar_postes()
            aud.check(seccion, "borrar deja el conteo en el valor inicial",
                      len(tras_borrar) == len(antes), f"{len(tras_borrar)}")
            aud.recoger_errores(seccion)
        except Exception as exc:
            aud.check(seccion, "flujo de postes", False, str(exc))

        # ── 6. Motores: sembrar caja/armario/cable y abrirlos ───────────────
        seccion = "Motores"
        ids = {}
        try:
            tipos = {}
            for cat in ("poste", "cajanap", "armario", "cables", "manga"):
                r = api("GET", f"/api/tipos/{cat}?proyecto_id={args.proyecto}")
                data = r.get("data") or []
                tipos[cat] = data[0]["id"] if data else None
            aud.check(seccion, "tipos necesarios disponibles",
                      all(tipos.get(c) for c in ("poste", "cajanap", "armario", "cables")),
                      str(tipos))

            poste = api("POST", "/api/elementos/", {
                "proyecto_id": args.proyecto, "tipo_id": tipos["poste"],
                "categoria": "poste", "lat": 7.8102, "lon": -72.2170,
                "propiedades_instancia": {"nombre": "POSTE AUDITORÍA"},
            })
            ids["poste"] = (poste.get("data", {}).get("properties") or {}).get("id")
            plat, plon = 7.8102, -72.2170

            caja = api("POST", "/api/elementos/", {
                "proyecto_id": args.proyecto, "tipo_id": tipos["cajanap"],
                "categoria": "cajanap", "lat": plat, "lon": plon,
                "poste_ref_id": ids["poste"],
                "propiedades_instancia": {"nombre": "CAJA AUDITORÍA", "estado_implantacion": "Implantado"},
            })
            ids["caja"] = (caja.get("data", {}).get("properties") or {}).get("id")

            armario = api("POST", "/api/elementos/", {
                "proyecto_id": args.proyecto, "tipo_id": tipos["armario"],
                "categoria": "armario", "lat": plat + 0.001, "lon": plon + 0.001,
                "propiedades_instancia": {"nombre": "ARMARIO AUDITORÍA", "estado_implantacion": "Implantado"},
            })
            ids["armario"] = (armario.get("data", {}).get("properties") or {}).get("id")

            cable = api("POST", "/api/elementos/", {
                "proyecto_id": args.proyecto, "tipo_id": tipos["cables"],
                "categoria": "cables",
                "coords_json": [[plon, plat], [plon + 0.001, plat + 0.001]],
                "propiedades_instancia": {
                    "nombre": "CABLE AUDITORÍA",
                    "extremo_A_id": ids["caja"], "extremo_B_id": ids["armario"],
                    "postes_intermedios": [ids["poste"]],
                },
            })
            ids["cable"] = (cable.get("data", {}).get("properties") or {}).get("id")
            aud.check(seccion, "sembrado caja + armario + cable",
                      all(ids.get(k) for k in ("caja", "armario", "cable")), str(ids))

            if tipos.get("manga"):
                manga = api("POST", "/api/elementos/", {
                    "proyecto_id": args.proyecto, "tipo_id": tipos["manga"],
                    "categoria": "manga", "lat": plat + 0.0005, "lon": plon + 0.0005,
                    "propiedades_instancia": {"nombre": "MANGA AUDITORÍA", "estado_implantacion": "Implantado"},
                })
                ids["manga"] = (manga.get("data", {}).get("properties") or {}).get("id")

            # Equipos del armario (OLT + splitter) para probar el motor nativo.
            if ids.get("armario"):
                api("POST", f"/api/contenedores/{ids['armario']}/dispositivos",
                    {"tipo": "OLT", "nombre": "OLT AUDITORÍA"})
                api("POST", f"/api/contenedores/{ids['armario']}/dispositivos",
                    {"tipo": "SPLITTER", "nombre": "SPLITTER AUDITORÍA", "division": "1x8"})

            if ids.get("armario"):
                try:
                    pagina.evaluate(
                        "async (id) => { await window.FTTHPopPapel.abrir(id, {categoria:'armario'}); }",
                        ids["armario"],
                    )
                    pagina.wait_for_selector("#popModalV25Native", state="visible", timeout=20000)
                    pagina.wait_for_timeout(2500)
                    texto = pagina.locator("#popModalV25Native").inner_text()
                    aud.check(seccion, "motor de armario abre", True,
                              " ".join(texto.split())[:120])
                    aud.check(seccion, "armario muestra equipos",
                              ("OLT" in texto.upper()) or ("PANEL" in texto.upper()))
                    aud.captura(pagina, "motor_armario")
                except Exception as exc:
                    aud.check(seccion, "motor de armario", False, str(exc))
                pagina.evaluate("() => { try { window.cerrarArmarioNativo(); } catch(_) {} }")
                pagina.wait_for_timeout(600)

            if ids.get("caja"):
                try:
                    pagina.evaluate(
                        "async (id) => { await window.FTTHPopPapel.abrir(id, {categoria:'cajanap'}); }",
                        ids["caja"],
                    )
                    pagina.wait_for_selector("#pop-papel-modal", state="visible", timeout=20000)
                    pagina.wait_for_timeout(2200)
                    texto = pagina.locator("#pop-papel-modal").inner_text()
                    aud.check(seccion, "motor de caja abre", True,
                              " ".join(texto.split())[:120])
                    aud.check(seccion, "caja ve el cable", "CABLE AUDITORÍA" in texto,
                              "cable presente" if "CABLE AUDITORÍA" in texto else "cable no listado")
                    aud.captura(pagina, "motor_caja")
                except Exception as exc:
                    aud.check(seccion, "motor de caja", False, str(exc))
                pagina.evaluate("() => { try { window.FTTHPopPapel.cerrar(); } catch(_) {} }")
                pagina.wait_for_timeout(600)

            if ids.get("manga"):
                try:
                    pagina.evaluate(
                        "async (id) => { await window.FTTHPopPapel.abrir(id, {categoria:'manga'}); }",
                        ids["manga"],
                    )
                    pagina.wait_for_selector("#pop-papel-modal", state="visible", timeout=20000)
                    pagina.wait_for_timeout(1800)
                    aud.check(seccion, "motor de manga abre", True)
                    aud.captura(pagina, "motor_manga")
                except Exception as exc:
                    aud.check(seccion, "motor de manga", False, str(exc))
                pagina.evaluate("() => { try { window.FTTHPopPapel.cerrar(); } catch(_) {} }")
                pagina.wait_for_timeout(600)

            if ids.get("cable"):
                try:
                    pagina.evaluate("(id) => window.FTTHFibraInspector.abrir(id)", ids["cable"])
                    pagina.wait_for_selector("text=Propiedades de Fibra", state="visible", timeout=20000)
                    pagina.wait_for_timeout(1800)
                    aud.check(seccion, "inspector de fibra abre", True)
                    aud.captura(pagina, "inspector_fibra")
                except Exception as exc:
                    aud.check(seccion, "inspector de fibra", False, str(exc))
                pagina.evaluate("() => { try { window.FTTHFibraInspector.cerrarInspector(); } catch(_) {} }")
                pagina.wait_for_timeout(600)

            if ids.get("caja"):
                try:
                    pagina.evaluate(
                        "(id) => window.FTTHDiagrama.abrir(id, {categoria:'cajanap'})",
                        ids["caja"],
                    )
                    pagina.wait_for_selector("#ftth-diagrama-modal", state="visible", timeout=20000)
                    pagina.wait_for_timeout(2000)
                    texto = pagina.locator("#ftth-diagrama-modal").inner_text()
                    aud.check(seccion, "diagrama lógico abre", True)
                    aud.check(seccion, "diagrama muestra el cable", "CABLE AUDITORÍA" in texto)
                    aud.captura(pagina, "diagrama_logico")
                except Exception as exc:
                    aud.check(seccion, "diagrama lógico", False, str(exc))
                pagina.evaluate("() => { try { window.FTTHDiagrama.cerrar(); } catch(_) {} }")
                pagina.wait_for_timeout(600)

            aud.recoger_errores(seccion)
        except Exception as exc:
            aud.check(seccion, "motores", False, str(exc))

        # ── 7. Clientes / CRM ───────────────────────────────────────────────
        seccion = "Clientes"
        try:
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(700)
            pagina.locator('div[title="Clientes"]').click()
            pagina.wait_for_selector("text=Clientes / Abonados", timeout=15000)
            pagina.wait_for_timeout(800)
            aud.check(seccion, "módulo de clientes abre", True)
            aud.captura(pagina, "clientes")

            pagina.get_by_text("Nuevo cliente", exact=True).first.click()
            pagina.fill('input[placeholder="Nombre completo o razón social"]', f"Cliente Auditoría {sufijo}")
            pagina.fill('input[placeholder="V-12345678"]', f"V-{sufijo}")
            pagina.fill('input[placeholder="Calle, número, sector"]', "Calle Auditoría, Sector Centro")
            pagina.fill('input[placeholder="7.766"]', "7.8102")
            pagina.fill('input[placeholder="-72.225"]', "-72.217")
            pagina.get_by_role("button", name="Guardar cliente").click()
            pagina.wait_for_selector("text=Cliente guardado.", timeout=15000)
            aud.check(seccion, "crear cliente", True)
            aud.captura(pagina, "cliente_creado")

            pagina.get_by_role("tab", name="Contratos (0)").click()
            pagina.fill('input[placeholder="Plan (ej. Fibra 300 Mbps)"]', "Fibra 300 Mbps")
            pagina.fill('input[placeholder="Precio"]', "25")
            pagina.get_by_role("button", name="Guardar", exact=True).first.click()
            pagina.wait_for_selector("text=Contrato guardado.", timeout=15000)
            aud.check(seccion, "crear contrato", True)

            pagina.get_by_role("tab", name="ONT (0)").click()
            pagina.fill('input[placeholder="Serie"]', f"ONT{sufijo}")
            pagina.fill('input[placeholder="Modelo"]', "HG8245H")
            pagina.fill('input[placeholder="MAC"]', "AA:BB:CC:11:22:33")
            pagina.get_by_role("button", name="Guardar", exact=True).first.click()
            pagina.wait_for_selector("text=ONT guardada.", timeout=15000)
            aud.check(seccion, "crear ONT", True)

            pagina.get_by_role("tab", name="CTO / Puerto").click()
            pagina.wait_for_timeout(900)
            pagina.get_by_text("Selecciona CTO...").click()
            pagina.wait_for_timeout(600)
            opciones = pagina.get_by_role("option")
            textos = opciones.all_inner_texts()
            indice = None
            for i, t in enumerate(textos):
                if "libre" in t.lower():
                    indice = i
                    break
            if indice is None:
                aud.skip(seccion, "asignar puerto CTO", "no hay CTO con puertos libres")
            else:
                opciones.nth(indice).click()
                pagina.wait_for_timeout(500)
                pagina.get_by_text("Selecciona puerto...").click()
                pagina.wait_for_timeout(400)
                pagina.get_by_role("option").filter(has_text="libre").first.click()
                pagina.get_by_role("button", name="Asignar puerto").click()
                pagina.wait_for_selector("text=Puerto asignado.", timeout=15000)
                aud.check(seccion, "asignar puerto CTO", True)
                aud.captura(pagina, "puerto_asignado")
                pagina.get_by_role("button", name="Liberar").first.click()
                pagina.wait_for_selector("text=Puerto liberado.", timeout=15000)
                aud.check(seccion, "liberar puerto CTO", True)
                pagina.get_by_role("button", name="Buscar cobertura").click()
                pagina.wait_for_timeout(1500)
                aud.check(seccion, "análisis de viabilidad", True)
                aud.captura(pagina, "viabilidad")

            pagina.get_by_role("button", name="Cerrar").last.click(timeout=5000)
            pagina.wait_for_timeout(2500)
            capa = pagina.evaluate("() => !!window.map.getLayer('ftth-clientes-layer')")
            aud.check(seccion, "capa de clientes en el mapa", capa)
            aud.captura(pagina, "mapa_clientes")
            aud.recoger_errores(seccion)
        except Exception as exc:
            aud.check(seccion, "clientes/CRM", False, str(exc))

        # ── 8. Exportación e importación ────────────────────────────────────
        seccion = "Datos"
        try:
            aud.check(
                seccion,
                "botón Exportar red visible",
                pagina.evaluate("() => !!document.getElementById('btn-export')"),
            )
            for fmt in ("geojson", "kml", "csv"):
                r = pagina.evaluate(
                    """async (fmt) => {
                      const res = await fetch(`/api/export/red?proyecto_id=5&formato=${fmt}`, {cache:'no-store'});
                      const texto = await res.text();
                      return {ok: res.ok, status: res.status, bytes: texto.length,
                              tipo: res.headers.get('content-type')};
                    }""",
                    fmt,
                )
                aud.check(seccion, f"exportar {fmt}", r.get("ok") and r.get("bytes", 0) > 0, str(r))

            antes = api("GET", f"/api/elementos/todos?proyecto_id={args.proyecto}")
            n_antes = len((antes.get("data") or {}).get("features", []))
            kml = ('<?xml version="1.0" encoding="UTF-8"?>'
                   '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>'
                   '<name>Punto importación</name><Point><coordinates>-72.2,7.8,0</coordinates>'
                   '</Point></Placemark></Document></kml>')
            imp = pagina.evaluate(
                """async (kml) => {
                  const fd = new FormData();
                  fd.append('file', new Blob([kml], {type:'application/vnd.google-earth.kml+xml'}), 'prueba.kml');
                  const res = await fetch('/api/v1/formats/import', {method:'POST', body: fd});
                  const data = await res.json().catch(() => ({}));
                  return {ok: res.ok, status: res.status, data};
                }""",
                kml,
            )
            aud.check(seccion, "importar KML (conversión)", imp.get("ok"), str(imp.get("data", {}))[:120])
            despues = api("GET", f"/api/elementos/todos?proyecto_id={args.proyecto}")
            n_despues = len((despues.get("data") or {}).get("features", []))
            aud.check(
                seccion,
                "la importación persiste en la red",
                n_despues > n_antes,
                f"elementos {n_antes} → {n_despues} (esperado: no persiste aún)",
            )
            if n_despues == n_antes:
                aud.nota(seccion, "brecha de importación",
                         "convierte a GeoJSON pero no crea elementos en el inventario")
            aud.recoger_errores(seccion)
        except Exception as exc:
            aud.check(seccion, "exportación/importación", False, str(exc))

        # ── 9. Brechas esperadas (reportes, campo, OLT, fotos, escala) ─────
        seccion = "Brechas"
        try:
            openapi = pagina.evaluate("async () => (await (await fetch('/openapi.json')).json())")
            rutas = list((openapi.get("paths") or {}).keys())

            def hay(*partes: str) -> bool:
                return any(all(p in r.lower() for p in partes) for r in rutas)

            rail = pagina.evaluate(
                """() => [...document.querySelectorAll('.oz-rail-item')]
                  .map(e => (e.getAttribute('title') || e.innerText || '').trim())"""
            )
            aud.nota(seccion, "accesos del rail", ", ".join([r for r in rail if r]))

            aud.check(seccion, "módulo de reportes implementado",
                      any("report" in r.lower() for r in rail) or hay("report"),
                      "rama wip-fase5-reportes, no fusionada")
            aud.check(seccion, "órdenes de trabajo implementadas",
                      any("operacion" in r.lower() or "orden" in r.lower() for r in rail)
                      or hay("orden") or hay("work"),
                      "Fase 4 no ejecutada")
            aud.check(seccion, "integración OLT/ONT implementada",
                      hay("olt") and hay("sync"),
                      "solo inventario manual")
            fotos = api("GET", f"/api/elementos/{ids.get('caja') or 1}/fotos")
            aud.check(seccion, "fotos reales disponibles",
                      bool(fotos.get("data")), f"GET /fotos → {fotos.get('data')}")
            aud.check(seccion, "multiempresa/tenant aplicado",
                      hay("tenant"),
                      "columnas preparadas, sin filtrado")
            aud.check(seccion, "PostGIS/índice espacial",
                      pagina.evaluate("() => false"),
                      "SQLite sin índice espacial")
            aud.recoger_errores(seccion)
        except Exception as exc:
            aud.check(seccion, "brechas", False, str(exc))

        navegador.close()

    aud.guardar()
    fallos = [r for r in aud.resultados if r["estado"] == "FAIL"]
    return 1 if fallos else 0


if __name__ == "__main__":
    raise SystemExit(main())
