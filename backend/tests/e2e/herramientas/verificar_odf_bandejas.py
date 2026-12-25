"""Smoke: bandejas ODF plegables en panel dinámico y matriz.

Crea un ODF 48 puertos = 6 bandejas × 8, lo instala en el armario 3 y verifica:
- panel dinámico: 6 cabeceras, plegar/desplegar cambia la altura;
- matriz: 6 bandejas por cara, el clic cambia la flecha y oculta puertos.
"""
from __future__ import annotations

import argparse
import re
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
    ap.add_argument("--url", default="http://127.0.0.1:8033/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--proyecto", type=int, default=1)
    ap.add_argument("--armario", type=int, default=3)
    ap.add_argument("--out", default="docs/depuracion/odf_bandejas")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:5]
    nombre = f"ODF 48x8 E2E {sufijo}"
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1440, "height": 900})
        errores: list[str] = []
        pagina.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        pagina.on("dialog", lambda d: d.accept())

        pagina.goto(args.url, wait_until="domcontentloaded")
        pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
        pagina.fill('input[autocomplete="username"]', args.username)
        pagina.fill('input[autocomplete="current-password"]', args.password)
        pagina.click('button[type="submit"]')
        pagina.wait_for_selector("#auth-user-mount", timeout=30000)
        pagina.evaluate("async () => { window.__e2eApp = (await import('/ui-islands/islands.js')).app; }")
        pagina.wait_for_timeout(4000)
        errores.clear()

        def api(method: str, path: str, body=None) -> dict:
            return pagina.evaluate(
                """async ([m,p,b])=>{const o={method:m,headers:{}};if(b!=null){o.headers['Content-Type']='application/json';o.body=JSON.stringify(b);}const r=await fetch(p,o);const d=await r.json().catch(()=>({}));return {ok:r.ok,status:r.status,data:d};}""",
                [method, path, body],
            )

        tipo = api("POST", "/api/tipos/", {
            "proyecto_id": args.proyecto,
            "categoria": "odf",
            "nombre_id": nombre,
            "propiedades": {"bandejas": 6, "puertos_bandeja": 8, "puertos": 48,
                            "conector": "SC/APC", "tamano": 2},
        })
        tipo_id = (tipo.get("data") or {}).get("id")
        if not tipo_id:
            print("No se pudo crear el tipo ODF:", tipo)
            navegador.close()
            return 1
        dev = api("POST", f"/api/contenedores/{args.armario}/dispositivos", {
            "tipo": "ODF", "nombre": nombre, "tipo_id": tipo_id,
        })
        dev_id = ((dev.get("data") or {}).get("dispositivo") or {}).get("id")
        if not dev_id:
            print("No se pudo instalar el ODF:", dev)
            api("DELETE", f"/api/tipos/{tipo_id}")
            navegador.close()
            return 1
        notas.append(f"ODF tipo #{tipo_id}, dispositivo #{dev_id}")

        # Estado limpio para que la prueba sea determinista.
        pagina.evaluate(
            """(aid) => {
              try {
                localStorage.removeItem('popDynBandejas_' + aid);
                localStorage.removeItem('popDynLayout_' + aid);
              } catch (_) {}
              try {
                if (typeof dyn !== 'undefined') {
                  dyn.bandejasCerradas = new Set();
                  dyn._bdFor = null;
                  dyn.layout = {};
                  dyn._layFor = null;
                }
              } catch (_) {}
            }""",
            args.armario,
        )
        pagina.evaluate("async (id)=>await window.__e2eApp.pop.abrir(id,{categoria:'armario'})", args.armario)
        pagina.wait_for_selector("#popModalV25Native", state="visible", timeout=20000)
        pagina.wait_for_timeout(2500)

        nodos = pagina.locator(".oz-dyn-odf")
        nodo = None
        for i in range(nodos.count()):
            if nombre in nodos.nth(i).inner_text():
                nodo = nodos.nth(i)
                break
        if nodo is None:
            fallos.append("El ODF no aparece en el panel dinámico")
        else:
            headers = nodo.locator(".oz-dyn-slot-hit")
            if headers.count() != 6:
                fallos.append(f"Panel dinámico: se esperaban 6 bandejas, hay {headers.count()}")
            boton = nodo.get_by_role("button", name=re.compile("Bandejas"))
            antes = nodo.bounding_box()["height"]
            boton.click()
            pagina.wait_for_timeout(700)
            despues = nodo.bounding_box()["height"]
            if abs(despues - antes) < 1:
                fallos.append(f"Panel dinámico: el botón Bandejas no cambió la altura ({antes} → {despues})")
            boton.click()
            pagina.wait_for_timeout(700)
            restaurada = nodo.bounding_box()["height"]
            if abs(restaurada - antes) > 1:
                fallos.append(f"Panel dinámico: el segundo clic no restauró la altura ({antes} → {despues} → {restaurada})")
            notas.append(f"Panel dinámico: altura {antes} → {despues} → {restaurada}")
            pagina.screenshot(path=str(salida / "01_dinamico.png"), full_page=True)

        # Matriz
        pagina.locator("#tTree").click()
        pagina.wait_for_timeout(1200)
        cab_btn = pagina.locator(f'#treeViewList button[data-v25e-click="toggle-matrix-cab"]').filter(has_text=f"Armario #{args.armario}").first
        if cab_btn.count() and cab_btn.get_attribute("aria-expanded") != "true":
            cab_btn.click()
        pagina.wait_for_timeout(700)
        panel_head = pagina.locator(f'#mxpanel-{dev_id} [data-v25e-click="toggle-matrix-panel"]').first
        if panel_head.count() and panel_head.get_attribute("aria-expanded") != "true":
            panel_head.click()
        pagina.wait_for_timeout(800)

        paneles = pagina.locator(".mx-accordion")
        panel = None
        for i in range(paneles.count()):
            if nombre in paneles.nth(i).inner_text():
                panel = paneles.nth(i)
                break
        if panel is None:
            fallos.append("El ODF no aparece en la matriz")
        else:
            visibles = panel.locator(".mx-tray:visible")
            if visibles.count() != 12:
                fallos.append(f"Matriz: se esperaban 12 cabeceras (6 por cara), hay {visibles.count()}")
            primera = visibles.first
            texto_antes = primera.inner_text()
            puertos_antes = panel.locator(".mx-tray-ports:visible").count()
            primera.click()
            pagina.wait_for_timeout(700)
            texto_despues = panel.locator(".mx-tray").first.inner_text()
            puertos_despues = panel.locator(".mx-tray-ports:visible").count()
            if "▾" in texto_antes and "▸" not in texto_despues:
                fallos.append("Matriz: el clic no cambió la flecha de la bandeja")
            if puertos_despues >= puertos_antes:
                fallos.append(f"Matriz: la bandeja cerrada no ocultó puertos ({puertos_antes} → {puertos_despues})")
            notas.append(f"Matriz: {texto_antes} → {texto_despues}; puertos {puertos_antes} → {puertos_despues}")
            pagina.screenshot(path=str(salida / "02_matriz.png"), full_page=True)

        # Limpieza
        pagina.evaluate("() => { try { window.__e2eApp.pop.cerrar(); } catch(_) {} }")
        pagina.wait_for_timeout(300)
        api("DELETE", f"/api/contenedores/{args.armario}/dispositivos/{dev_id}?forzar=true")
        api("DELETE", f"/api/tipos/{tipo_id}")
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
    print(f"\nOK: bandejas ODF plegables verificadas. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
