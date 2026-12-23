"""Verifica en el navegador la ventana "Informe" y la ventana "Modificar".

Se apoya en el dataset de ejemplo (`openInformeDemo`), así que NO modifica la
base de datos del proyecto (sólo crea y borra un usuario `lectura` temporal,
igual que `verificar_rol_ui.py`).

Comprueba:
  lectura:
    - `FTTHAuth.canWrite()` es false / `<html data-rol="lectura">`
    - el dock de objetos (`#techDock`) está oculto; la isla de herramientas de
      red sigue visible (medir/informe son de sólo lectura)
    - en el Informe, "Modificar" y "Eliminar" están deshabilitados aun con filas
      seleccionadas
  admin:
    - el Informe trae las 15 pestañas y filtra por el polígono del ejemplo
      (Cajas = 2 filas; `GEN_1X8` / `CAJA 1X8 2DO` / `3 Verde` / `1 Azul` / `NAP 2LVL`)
    - con una fila seleccionada, "Modificar" abre la ventana "Modificar" con las
      4 opciones: Tipo, Color, Adicionar etiquetas, Eliminar etiquetas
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

TABS_ESPERADAS = [
    "General",
    "Cables",
    "Cajas",
    "POP",
    "Gabinetes",
    "Clientes",
    "Prospecto",
    "Inmuebles",
    "Condominios",
    "Postes",
    "Cámaras",
    "Ductos",
    "Equipos",
    "Regiones",
    "Pendientes",
]
OPCIONES_MODIFICAR = ["Tipo", "Color", "Adicionar etiquetas", "Eliminar etiquetas"]


def _login(pagina, url: str, usuario: str, password: str):
    pagina.goto(url, wait_until="domcontentloaded")
    pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
    pagina.fill('input[autocomplete="username"]', usuario)
    pagina.fill('input[autocomplete="current-password"]', password)
    pagina.click('button[type="submit"]')
    pagina.wait_for_selector("#auth-user-mount", timeout=30000)
    pagina.wait_for_timeout(2500)


def _abrir_demo(pagina):
    pagina.evaluate("() => window.ShadcnIslands?.openInformeDemo?.()")
    pagina.wait_for_selector('[role="dialog"][aria-label="Informe"]', timeout=15000)
    pagina.wait_for_timeout(700)


def _tabs(pagina) -> list[str]:
    return pagina.evaluate(
        """() => Array.from(document.querySelectorAll('[role="dialog"][aria-label="Informe"] [role="tab"]'))
              .map(t => t.innerText.replace(/\\s+/g, ' ').trim().split(' ')[0])"""
    )


def _boton(pagina, texto: str) -> dict:
    return pagina.evaluate(
        """(texto) => {
          const m = document.querySelector('[role="dialog"][aria-label="Informe"]');
          if (!m) return {existe: false};
          const b = Array.from(m.querySelectorAll('footer button')).find(x => x.innerText.trim() === texto);
          return b ? {existe: true, deshabilitado: Boolean(b.disabled)} : {existe: false};
        }""",
        texto,
    )


def _marcar_primera_fila(pagina):
    pagina.locator('[role="dialog"][aria-label="Informe"] tbody tr').first.locator(
        'button[role="checkbox"]'
    ).click()
    pagina.wait_for_timeout(300)

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/informe_area")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    usuario_lectura = f"lectura_{sufijo}"
    password_lectura = "lectura12345"
    fallos: list[str] = []
    notas: list[str] = []
    usuario_id = None
    errores: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()

        # ── Admin: prepara el usuario lectura temporal ───────────────────────
        ctx_admin = navegador.new_context(viewport={"width": 1500, "height": 900})
        admin = ctx_admin.new_page()
        admin.on("pageerror", lambda exc: errores.append(f"pageerror admin: {exc}"))
        _login(admin, args.url, args.username, args.password)
        errores.clear()

        creado = admin.evaluate(
            """async ([u, p]) => {
              const r = await fetch('/api/auth/usuarios', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({username: u, password: p, rol: 'lectura'})
              });
              const d = await r.json().catch(() => ({}));
              return {ok: r.ok, status: r.status, id: d.id, detail: d.detail};
            }""",
            [usuario_lectura, password_lectura],
        )
        if not creado.get("ok"):
            fallos.append(f"No se pudo crear el usuario lectura: {creado}")
        else:
            usuario_id = creado.get("id")
            notas.append(f"Usuario lectura #{usuario_id} creado")

        # ── lectura: el Informe no permite escribir ──────────────────────────
        ctx_lectura = navegador.new_context(viewport={"width": 1500, "height": 900})
        lectura = ctx_lectura.new_page()
        lectura.on("pageerror", lambda exc: errores.append(f"pageerror lectura: {exc}"))
        _login(lectura, args.url, usuario_lectura, password_lectura)
        lectura.wait_for_function(
            "() => Boolean(window.ShadcnIslands) && Boolean(window.map)", timeout=60000
        )
        lectura.wait_for_timeout(1500)

        estado = lectura.evaluate(
            """() => ({
              rol: document.documentElement.dataset.rol,
              canWrite: window.FTTHAuth && window.FTTHAuth.canWrite ? window.FTTHAuth.canWrite() : null,
              dock: getComputedStyle(document.getElementById('object-dock-mount')).display,
              herramientas: Boolean(document.querySelector('#herramientas-red-mount button[aria-label="Herramientas de red"]')),
            })"""
        )
        if estado.get("rol") != "lectura":
            fallos.append(f"lectura: data-rol esperado lectura, hay {estado.get('rol')}")
        if estado.get("canWrite") is not False:
            fallos.append(f"lectura: canWrite esperado false, hay {estado.get('canWrite')}")
        if estado.get("dock") != "none":
            fallos.append(f"lectura: #object-dock-mount debería ocultarse, display={estado.get('dock')}")
        if not estado.get("herramientas"):
            fallos.append("lectura: falta el botón 'Herramientas de red'")
        notas.append(
            f"lectura: rol={estado.get('rol')} canWrite={estado.get('canWrite')} dock={estado.get('dock')}"
        )

        _abrir_demo(lectura)
        lectura.locator('[role="dialog"][aria-label="Informe"] [role="tab"]', has_text="Cajas").first.click()
        lectura.wait_for_timeout(500)
        _marcar_primera_fila(lectura)
        modificar_ro = _boton(lectura, "Modificar")
        eliminar_ro = _boton(lectura, "Eliminar")
        if modificar_ro.get("existe") and not modificar_ro.get("deshabilitado"):
            fallos.append("lectura: 'Modificar' debería estar deshabilitado")
        if eliminar_ro.get("existe") and not eliminar_ro.get("deshabilitado"):
            fallos.append("lectura: 'Eliminar' debería estar deshabilitado")
        notas.append(f"lectura: Modificar={modificar_ro} Eliminar={eliminar_ro}")
        lectura.screenshot(path=str(salida / "01_informe_lectura.png"), full_page=True)
        ctx_lectura.close()


        # ── admin: pestañas, filtro del ejemplo y ventana Modificar ──────────
        _abrir_demo(admin)
        tabs = _tabs(admin)
        if tabs != TABS_ESPERADAS:
            fallos.append(f"admin: pestañas esperadas {TABS_ESPERADAS}, hay {tabs}")
        admin.locator('[role="dialog"][aria-label="Informe"] [role="tab"]', has_text="Cajas").first.click()
        admin.wait_for_timeout(500)
        cajas = admin.evaluate(
            """() => {
              const m = document.querySelector('[role="dialog"][aria-label="Informe"]');
              const filas = Array.from(m.querySelectorAll('tbody tr'));
              return {
                filas: filas.length,
                primera: filas[0] ? Array.from(filas[0].querySelectorAll('td')).map(td => td.innerText.trim()) : [],
              };
            }"""
        )
        if cajas.get("filas") != 2:
            fallos.append(f"admin: Cajas del ejemplo deberían ser 2 filas, hay {cajas.get('filas')}")
        primera = cajas.get("primera") or []
        for esperado in ("GEN_1X8", "CAJA 1X8 2DO", "3 Verde", "1 Azul", "NAP 2LVL"):
            if esperado not in primera:
                fallos.append(f"admin: falta '{esperado}' en la primera fila de Cajas: {primera}")
        notas.append(f"admin: pestañas={len(tabs)} · Cajas={cajas.get('filas')} filas")

        _marcar_primera_fila(admin)
        modificar_adm = _boton(admin, "Modificar")
        if not modificar_adm.get("existe") or modificar_adm.get("deshabilitado"):
            fallos.append(f"admin: 'Modificar' debería estar habilitado con 1 fila: {modificar_adm}")
        admin.locator('[role="dialog"][aria-label="Informe"] footer button', has_text="Modificar").click()
        admin.wait_for_selector('[role="dialog"][aria-label="Modificar"]', timeout=10000)
        admin.wait_for_timeout(400)
        ventana = admin.evaluate(
            """() => {
              const w = document.querySelector('[role="dialog"][aria-label="Modificar"]');
              return {
                titulo: w.querySelector('h2')?.innerText,
                botones_cabecera: Array.from(w.querySelectorAll('header button')).map(b => b.title),
                placeholder: w.querySelector('button[role="combobox"]')?.innerText.trim(),
              };
            }"""
        )
        if ventana.get("titulo") != "Modificar":
            fallos.append(f"Modificar: título inesperado {ventana.get('titulo')}")
        if ventana.get("placeholder") != "Seleccione el atributo a modificar":
            fallos.append(f"Modificar: placeholder inesperado {ventana.get('placeholder')}")
        admin.locator('[role="dialog"][aria-label="Modificar"] button[role="combobox"]').first.click()
        admin.wait_for_timeout(500)
        opciones = admin.evaluate(
            """() => Array.from(document.querySelectorAll('[role="option"]')).map(o => o.innerText.trim())"""
        )
        if opciones != OPCIONES_MODIFICAR:
            fallos.append(f"Modificar: opciones esperadas {OPCIONES_MODIFICAR}, hay {opciones}")
        notas.append(f"Modificar: ventana={ventana} opciones={opciones}")
        admin.keyboard.press("Escape")
        admin.wait_for_timeout(200)
        admin.locator('[role="dialog"][aria-label="Modificar"] header button[title^="Cerrar"]').click()
        admin.wait_for_timeout(300)
        sigue = admin.evaluate(
            "() => Boolean(document.querySelector('[role=\"dialog\"][aria-label=\"Modificar\"]'))"
        )
        if sigue:
            fallos.append("Modificar: la ventana no se cerró")
        admin.screenshot(path=str(salida / "02_informe_admin.png"), full_page=True)

        # ── Admin: limpieza del usuario temporal ─────────────────────────────
        if usuario_id:
            borrado = admin.evaluate(
                """async (id) => {
                  const r = await fetch(`/api/auth/usuarios/${id}`, {method: 'DELETE'});
                  return {ok: r.ok, status: r.status};
                }""",
                usuario_id,
            )
            if not borrado.get("ok"):
                fallos.append(f"No se pudo borrar el usuario de prueba: {borrado}")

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
    print(f"\nOK: Informe y Modificar verificados. Capturas en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

