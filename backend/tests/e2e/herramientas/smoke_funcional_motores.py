"""Smoke funcional: crear splitter, abrir motor, guardar, reabrir y verificar.

Uso:
    cd backend
    python tests/e2e/herramientas/smoke_funcional_motores.py \
        --url http://127.0.0.1:8016 --username admin --password 12345678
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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8016/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--proyecto", type=int, default=1)
    parser.add_argument("--out", default="docs/depuracion/funcional")
    args = parser.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("console", lambda msg: errores.append(f"console: {msg.text}")
                  if msg.type == "error" else None)
        pagina.on("dialog", lambda d: d.accept())

        def cerrar_seccion(nombre: str):
            for e in errores:
                fallos.append(f"{nombre}: {e}")
            errores.clear()

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
        pagina.wait_for_timeout(4500)
        errores.clear()

        features = pagina.evaluate(
            """
            async (pid) => {
              const res = await fetch(`/api/elementos/todos?proyecto_id=${pid}&_t=${Date.now()}`, {cache:'no-store'});
              if (!res.ok) return {features: []};
              return await res.json();
            }
            """,
            args.proyecto,
        )
        features = features.get("features", []) if isinstance(features, dict) else []
        por_cat: dict[str, list] = {}
        for f in features:
            cat = str((f.get("properties") or {}).get("categoria") or "").lower()
            por_cat.setdefault(cat, []).append(f)

        armarios = por_cat.get("armario", [])
        cajas = por_cat.get("cajanap", [])
        mangas = por_cat.get("manga", [])

        # Armario: solo verificar que renderiza el contenido rico existente.
        if armarios:
            aid = int((armarios[0].get("properties") or {}).get("id"))
            pagina.evaluate("async (id) => { await window.__e2eApp.pop.abrir(id, {categoria:'armario'}); }", aid)
            try:
                pagina.wait_for_selector("#popModalV25Native", state="visible", timeout=20000)
                pagina.wait_for_timeout(2500)
                texto = pagina.locator("#popModalV25Native").inner_text()
                if "OLT" not in texto and "EQUIPO" not in texto:
                    fallos.append("Armario: no aparece contenido de equipos.")
                pagina.screenshot(path=str(salida / "01_armario.png"), full_page=True)
            except Exception as exc:
                fallos.append(f"Armario #{aid}: {exc}")
            pagina.evaluate("() => { try { window.__e2eApp.pop.cerrar(); } catch(_) {} }")
            pagina.wait_for_timeout(500)
            cerrar_seccion("Armario")

        # Caja y manga: crear splitter real, abrir, guardar/cerrar, reabrir.
        for categoria, elementos, archivo in [
            ("cajanap", cajas, "02_caja.png"),
            ("manga", mangas, "03_manga.png"),
        ]:
            if not elementos:
                notas.append(f"No hay {categoria} en la BD")
                continue
            eid = int((elementos[0].get("properties") or {}).get("id"))
            serie = f"TEST-{categoria.upper()}-{uuid.uuid4().hex[:6]}"
            creado = pagina.evaluate(
                """
                async ([eid, serie]) => {
                  const res = await fetch(`/api/elementos/${eid}/dispositivos`, {
                    method: 'POST',
                    headers: {'Content-Type':'application/json'},
                    body: JSON.stringify({tipo:'splitter', division:'1x8', serie}),
                  });
                  const data = await res.json().catch(() => ({}));
                  return {ok: res.ok, status: res.status, data};
                }
                """,
                [eid, serie],
            )
            if not creado.get("ok"):
                fallos.append(f"{categoria}: no se pudo crear splitter ({creado})")
                continue
            device_id = (creado.get("data") or {}).get("id")
            if not device_id:
                fallos.append(f"{categoria}: respuesta sin id de dispositivo: {creado}")
                continue

            pagina.evaluate(
                "async ([id, cat]) => { await window.__e2eApp.popPapel.abrir(id, {categoria: cat}); }",
                [eid, categoria],
            )
            try:
                pagina.wait_for_selector("#pop-papel-modal", state="visible", timeout=20000)
                pagina.wait_for_timeout(2000)
                texto = pagina.locator("#pop-papel-modal").inner_text()
                if serie not in texto:
                    fallos.append(f"{categoria}: el splitter {serie} no aparece al abrir")
                pagina.screenshot(path=str(salida / archivo), full_page=True)

                # Guardar y cerrar desde el propio motor.
                pagina.get_by_role("button", name="GUARDAR Y CERRAR").click()
                pagina.wait_for_selector("#pop-papel-modal", state="hidden", timeout=15000)
                pagina.wait_for_timeout(800)

                # Reabrir y comprobar persistencia visual.
                pagina.evaluate(
                    "async ([id, cat]) => { await window.__e2eApp.popPapel.abrir(id, {categoria: cat}); }",
                    [eid, categoria],
                )
                pagina.wait_for_selector("#pop-papel-modal", state="visible", timeout=20000)
                pagina.wait_for_timeout(1500)
                texto2 = pagina.locator("#pop-papel-modal").inner_text()
                if serie not in texto2:
                    fallos.append(f"{categoria}: el splitter {serie} no persistió tras guardar")
                pagina.screenshot(path=str(salida / f"{categoria}_reabierta.png"), full_page=True)
            except Exception as exc:
                fallos.append(f"{categoria} #{eid}: {exc}")
            pagina.evaluate("() => { try { window.__e2eApp.popPapel.cerrar(); } catch(_) {} }")
            pagina.wait_for_timeout(500)
            cerrar_seccion(categoria)

            # Limpieza en la BD sintética.
            pagina.evaluate(
                "async ([eid, did]) => { await fetch(`/api/elementos/${eid}/dispositivos/${did}`, {method:'DELETE'}); }",
                [eid, device_id],
            )

        navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: motores funcionales (crear/guardar/reabrir). Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
