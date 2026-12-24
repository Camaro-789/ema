"""Smoke funcional de armario: conectar OLT ↔ splitter y guardar posiciones.

Uso:
    cd backend
    python tests/e2e/herramientas/smoke_armario_funcional.py \
        --url http://127.0.0.1:8017 --username admin --password 12345678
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
    parser.add_argument("--url", default="http://127.0.0.1:8017/")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", default="12345678")
    parser.add_argument("--armario", type=int, default=3)
    parser.add_argument("--out", default="docs/depuracion/armario")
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

        def cerrar_seccion(nombre: str) -> None:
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

        def get(path: str) -> dict:
            return pagina.evaluate(
                """
                async (ruta) => {
                  const res = await fetch(ruta, {cache:'no-store'});
                  const data = await res.json().catch(() => ({}));
                  return {ok: res.ok, status: res.status, data};
                }
                """,
                path,
            )

        def post(path: str, body: dict) -> dict:
            return pagina.evaluate(
                """
                async ([ruta, body]) => {
                  const res = await fetch(ruta, {
                    method: 'POST',
                    headers: {'Content-Type':'application/json'},
                    body: JSON.stringify(body),
                  });
                  const data = await res.json().catch(() => ({}));
                  return {ok: res.ok, status: res.status, data};
                }
                """,
                [path, body],
            )

        aid = args.armario
        dto = get(f"/api/contenedores/{aid}/diagrama")
        if not dto.get("ok"):
            fallos.append(f"No se pudo cargar el diagrama: {dto}")
            raise SystemExit(1)

        datos = dto["data"]
        dispositivos = datos.get("dispositivos") or []
        puertos = datos.get("puertos") or []
        conexiones = datos.get("conexiones") or []
        print("Diagrama:", {
            "dispositivos": len(dispositivos),
            "puertos": len(puertos),
            "conexiones": len(conexiones),
            "revision": datos.get("revision"),
        })

        olt = next((d for d in dispositivos if str(d.get("tipo") or "").lower() == "olt"), None)
        splitter = next((d for d in dispositivos if str(d.get("tipo") or "").lower() == "splitter"), None)
        if not olt or not splitter:
            notas.append("No hay OLT y splitter en el armario para probar conexión")
        else:
            olt_id = int(olt["id"])
            pon = next(
                (
                    p for p in puertos
                    if int(p.get("dispositivo_id") or 0) == olt_id
                    and str(p.get("etiqueta") or "").upper().startswith("PON")
                    and (p.get("estado") or "libre") == "libre"
                ),
                None,
            )
            # Cualquier entrada IN libre de cualquier splitter (no solo del primero).
            entrada = next(
                (
                    p for p in puertos
                    if (p.get("estado") or "libre") == "libre"
                    and (
                        str(p.get("direccion") or "").upper() == "IN"
                        or str(p.get("etiqueta") or "").upper().startswith("IN")
                    )
                    and any(
                        int(d.get("id") or 0) == int(p.get("dispositivo_id") or 0)
                        and str(d.get("tipo") or "").lower() == "splitter"
                        for d in dispositivos
                    )
                ),
                None,
            )
            spl_id = int(entrada["dispositivo_id"]) if entrada else 0
            if not pon or not entrada:
                notas.append("No se encontró PON libre y entrada de splitter")
            else:
                conexion = post(
                    f"/api/contenedores/{aid}/conexiones",
                    {
                        "origen": {
                            "tipo": "OLT",
                            "eq_id": olt_id,
                            "puerto": pon.get("etiqueta"),
                            "puerto_id": pon.get("id"),
                        },
                        "destino": {
                            "tipo": "SPLITTER",
                            "eq_id": spl_id,
                            "puerto": entrada.get("etiqueta"),
                            "puerto_id": entrada.get("id"),
                        },
                        "operation_id": f"smoke-{uuid.uuid4().hex[:8]}",
                    },
                )
                if not conexion.get("ok") and conexion.get("status") != 409:
                    fallos.append(f"No se pudo crear la conexión OLT↔splitter: {conexion}")
                else:
                    if conexion.get("status") == 409:
                        notas.append("La conexión ya existía (409), se acepta como válida")
                    dto2 = get(f"/api/contenedores/{aid}/diagrama")
                    conexiones2 = (dto2.get("data") or {}).get("conexiones") or []
                    if len(conexiones2) < len(conexiones):
                        fallos.append("La conexión desapareció del DTO tras recargar")
                    else:
                        notas.append(f"Conexiones en DTO: {len(conexiones)} → {len(conexiones2)}")

            # Posiciones del lienzo
            revision = (get(f"/api/contenedores/{aid}/diagrama").get("data") or {}).get("revision")
            payload = {
                "posiciones": [{"dispositivo_id": spl_id, "x": 111.5, "y": 222.5}],
                "operation_id": f"smoke-pos-{uuid.uuid4().hex[:8]}",
            }
            if revision is not None:
                payload["base_revision"] = revision
            pos = post(f"/api/contenedores/{aid}/posiciones", payload)
            if not pos.get("ok"):
                fallos.append(f"No se pudieron guardar posiciones: {pos}")
            else:
                dto3 = get(f"/api/contenedores/{aid}/diagrama")
                posiciones = (dto3.get("data") or {}).get("posiciones") or {}
                # El DTO usa {dispositivo_id: {"x": ..., "y": ...}}, no una lista.
                pos = posiciones.get(str(spl_id)) or {}
                encontrada = (
                    isinstance(pos, dict)
                    and abs(float(pos.get("x") or 0) - 111.5) < 0.01
                    and abs(float(pos.get("y") or 0) - 222.5) < 0.01
                )
                if not encontrada:
                    fallos.append(f"La posición no persistió: {posiciones}")
                else:
                    notas.append("Posición del splitter persistió correctamente")

        # Abrir el motor y guardar evidencia.
        pagina.evaluate("async (id) => { await window.__e2eApp.popPapel.abrir(id, {categoria:'armario'}); }", aid)
        try:
            pagina.wait_for_selector("#popModalV25Native", state="visible", timeout=20000)
            pagina.wait_for_timeout(2000)
            pagina.screenshot(path=str(salida / "armario_funcional.png"), full_page=True)
        except Exception as exc:
            fallos.append(f"Armario #{aid} no abrió: {exc}")
        pagina.evaluate("() => { try { window.cerrarArmarioNativo(); } catch(_) {} }")
        pagina.wait_for_timeout(500)
        cerrar_seccion("Armario")

        navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: armario funcional. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
