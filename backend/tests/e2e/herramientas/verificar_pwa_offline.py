"""Verificación de PWA/offline: recarga sin red y cola de cambios de campo."""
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
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8025/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--out", default="docs/depuracion/pwa_offline")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()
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

        sw = pagina.evaluate(
            """async () => {
              if (!('serviceWorker' in navigator)) return 'sin-soporte';
              const reg = await navigator.serviceWorker.ready;
              return reg.active ? 'activo' : 'sin-activo';
            }"""
        )
        notas.append(f"Service worker: {sw}")
        if sw != "activo":
            fallos.append("El service worker no quedó activo")

        def api(method: str, path: str, body=None) -> dict:
            return pagina.evaluate(
                """async ([m,p,b])=>{const o={method:m,headers:{}};if(b!=null){o.headers['Content-Type']='application/json';o.body=JSON.stringify(b);}const r=await fetch(p,o);const d=await r.json().catch(()=>({}));return {ok:r.ok,status:r.status,data:d};}""",
                [method, path, body],
            )

        # Orden para probar la cola offline.
        orden = api("POST", "/api/operaciones/ordenes", {
            "proyecto_id": args.proyecto,
            "titulo": f"OFFLINE {sufijo}",
            "prioridad": "media",
            "checklist": [{"texto": "Tarea offline"}],
        })
        orden_id = (orden.get("data") or {}).get("id")
        if not orden_id:
            fallos.append("No se pudo crear la orden de prueba")
            navegador.close()
            return 1

        pagina.locator("#btn-operaciones").click()
        pagina.wait_for_timeout(1200)
        pagina.get_by_role("button", name="Abrir").first.click()
        pagina.wait_for_timeout(800)

        contexto.set_offline(True)
        pagina.wait_for_timeout(400)
        banners = pagina.locator("#pwa-offline-banner").count()
        if banners == 0:
            fallos.append("No apareció el banner de sin conexión")
        pagina.get_by_role("checkbox").first.click()
        pagina.wait_for_selector("text=checklist guardado localmente", timeout=10000)
        pagina.wait_for_timeout(500)
        if "por sincronizar" not in pagina.inner_text("body"):
            fallos.append("No se muestra el contador de cambios pendientes")
        pagina.screenshot(path=str(salida / "01_offline_cambio.png"), full_page=True)

        contexto.set_offline(False)
        try:
            pagina.wait_for_selector("text=Cambios pendientes sincronizados", timeout=20000)
        except Exception:
            fallos.append("La cola offline no se sincronizó al volver la conexión")
        pagina.wait_for_timeout(800)

        datos = api("GET", f"/api/operaciones/ordenes/{orden_id}")
        checklist = (datos.get("data") or {}).get("checklist") or []
        if not checklist or not checklist[0].get("hecho"):
            fallos.append(f"El checklist no se sincronizó: {checklist}")

        # Recarga completamente sin red: debe cargar el shell desde caché.
        contexto.set_offline(True)
        pagina.reload(wait_until="domcontentloaded")
        pagina.wait_for_timeout(2500)
        texto = pagina.inner_text("body")
        if "Sin conexión" not in texto:
            fallos.append("La recarga offline no mostró el banner")
        if "MapOlt" not in texto and "PROYECTO" not in texto.upper():
            fallos.append("La recarga offline no cargó el shell de la app")
        pagina.screenshot(path=str(salida / "02_recarga_offline.png"), full_page=True)
        contexto.set_offline(False)

        # Limpieza
        api("DELETE", f"/api/operaciones/ordenes/{orden_id}")
        if errores:
            fallos.extend(errores)
        navegador.close()

    print("\nNotas:")
    for n in notas:
        print(" -", n)
    if fallos:
        print("\nERRORES:")
        for e in fallos:
            print(" -", e)
        return 1
    print(f"\nOK: PWA/offline verificada. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
