"""Verifica en el navegador que el rol se refleja en la UI (Fase C).

Admin ve acciones de escritura. Un usuario `lectura`:
- `FTTHAuth.canWrite()` es false y `<html data-rol="lectura">`;
- el dock de objetos del mapa está oculto;
- el catálogo muestra "Solo lectura" y no ofrece "Nuevo OLT".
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


def _login(pagina, url: str, usuario: str, password: str):
    pagina.goto(url, wait_until="domcontentloaded")
    pagina.wait_for_selector("text=Acceso al sistema", timeout=20000)
    pagina.fill('input[autocomplete="username"]', usuario)
    pagina.fill('input[autocomplete="current-password"]', password)
    pagina.click('button[type="submit"]')
    pagina.wait_for_selector("#auth-user-mount", timeout=30000)
    pagina.wait_for_timeout(3000)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8036/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/permisos_faseC")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    sufijo = uuid.uuid4().hex[:6]
    usuario_lectura = f"lectura_{sufijo}"
    password_lectura = "lectura12345"
    fallos: list[str] = []
    notas: list[str] = []
    usuario_id = None

    with sync_playwright() as p:
        navegador = p.chromium.launch()

        # ── Admin: crea el usuario de lectura ──────────────────────────────
        ctx_admin = navegador.new_context(viewport={"width": 1440, "height": 900})
        admin = ctx_admin.new_page()
        errores: list[str] = []
        admin.on("pageerror", lambda exc: errores.append(f"pageerror: {exc}"))
        _login(admin, args.url, args.username, args.password)
        errores.clear()

        creado = admin.evaluate(
            """async ([u,p]) => {
              const r = await fetch('/api/auth/usuarios', {
                method: 'POST',
                headers: {'Content-Type':'application/json'},
                body: JSON.stringify({username:u, password:p, rol:'lectura'})
              });
              const d = await r.json().catch(()=>({}));
              return {ok:r.ok, status:r.status, id:d.id, detail:d.detail};
            }""",
            [usuario_lectura, password_lectura],
        )
        if not creado.get("ok"):
            fallos.append(f"No se pudo crear el usuario lectura: {creado}")
        else:
            usuario_id = creado.get("id")
            notas.append(f"Usuario lectura #{usuario_id} creado")

        # ── Lectura: comprobar UI ──────────────────────────────────────────
        ctx_lectura = navegador.new_context(viewport={"width": 1440, "height": 900})
        lectura = ctx_lectura.new_page()
        lectura.on("pageerror", lambda exc: errores.append(f"pageerror lectura: {exc}"))
        _login(lectura, args.url, usuario_lectura, password_lectura)

        estado = lectura.evaluate(
            """() => ({
              rol: document.documentElement.dataset.rol,
              canWrite: window.FTTHAuth && window.FTTHAuth.canWrite ? window.FTTHAuth.canWrite() : null,
              dock: getComputedStyle(document.getElementById('object-dock-mount')).display,
            })"""
        )
        if estado.get("rol") != "lectura":
            fallos.append(f"data-rol esperado lectura, hay {estado.get('rol')}")
        if estado.get("canWrite") is not False:
            fallos.append(f"canWrite esperado false, hay {estado.get('canWrite')}")
        if estado.get("dock") != "none":
            fallos.append(f"#object-dock-mount debería ocultarse, display={estado.get('dock')}")
        notas.append(f"Lectura: rol={estado.get('rol')} canWrite={estado.get('canWrite')} dock={estado.get('dock')}")

        # Catálogo: sin botón Nuevo y con aviso de solo lectura.
        lectura.locator("#btn-menu-tipos").click()
        lectura.wait_for_timeout(350)
        lectura.locator('.sub-tipo-btn[data-clave="olt"]').click()
        lectura.wait_for_timeout(1500)
        nuevo = lectura.get_by_role("button", name="Nuevo OLT").count()
        solo_lectura = lectura.get_by_text("Solo lectura", exact=False).count()
        if nuevo:
            fallos.append(f"El rol lectura ve {nuevo} botón(es) Nuevo OLT")
        if not solo_lectura:
            fallos.append("No aparece el aviso Solo lectura en el catálogo")
        notas.append(f"Catálogo lectura: Nuevo OLT={nuevo}, aviso Solo lectura={solo_lectura}")
        lectura.screenshot(path=str(salida / "01_catalogo_solo_lectura.png"), full_page=True)

        # Clientes: sin botón de alta.
        lectura.evaluate("() => window.ShadcnIslands?.openClientes?.()")
        lectura.wait_for_timeout(1500)
        nuevo_cliente = lectura.get_by_role("button", name=re.compile("Nuevo cliente")).count()
        if nuevo_cliente:
            fallos.append(f"El rol lectura ve {nuevo_cliente} botón(es) Nuevo cliente")
        notas.append(f"Clientes lectura: Nuevo cliente={nuevo_cliente}")

        # Operaciones: sin botón de nueva orden.
        lectura.evaluate("() => window.ShadcnIslands?.openOperaciones?.()")
        lectura.wait_for_timeout(1500)
        nueva_orden = lectura.get_by_role("button", name=re.compile("Nueva orden")).count()
        if nueva_orden:
            fallos.append(f"El rol lectura ve {nueva_orden} botón(es) Nueva orden")
        notas.append(f"Operaciones lectura: Nueva orden={nueva_orden}")
        lectura.screenshot(path=str(salida / "02_islas_solo_lectura.png"), full_page=True)

        # ── Admin: panel de empresas (solo plataforma) ─────────────────────
        admin.locator("#auth-user-mount button").first.click()
        admin.wait_for_timeout(400)
        admin.get_by_text("Usuarios y roles", exact=True).click()
        admin.wait_for_timeout(900)
        panel_empresas = admin.get_by_text("Empresas (multiempresa)", exact=False).count()
        if not panel_empresas:
            fallos.append("El admin de plataforma no ve el panel de empresas")
        nombre_empresa = f"E2E Empresa {sufijo}"
        admin.get_by_placeholder("Nombre de la nueva empresa").fill(nombre_empresa)
        admin.get_by_role("button", name="Crear empresa").click()
        admin.wait_for_timeout(1200)
        creada_visible = admin.get_by_text(nombre_empresa, exact=False).count()
        if not creada_visible:
            fallos.append("La empresa creada no aparece en el panel")
        notas.append(f"Panel de empresas: visible={panel_empresas}, creada={creada_visible}")
        admin.screenshot(path=str(salida / "03_panel_empresas.png"), full_page=True)

        # Claves de API (API pública)
        panel_keys = admin.get_by_text("Claves de API", exact=False).count()
        if not panel_keys:
            fallos.append("El admin no ve la sección Claves de API")
        admin.get_by_placeholder("Nombre de la integración").fill(f"E2E Key {sufijo}")
        admin.get_by_role("button", name="Crear clave").click()
        admin.wait_for_timeout(1200)
        clave_visible = admin.locator("code", has_text="fmk_").count()
        if not clave_visible:
            fallos.append("No se mostró la clave de API recién creada")
        fila_key = admin.locator("tr", has_text=f"E2E Key {sufijo}").first
        if fila_key.count():
            fila_key.get_by_role("button", name="Revocar").click()
            admin.wait_for_timeout(900)
        notas.append(f"Claves de API: visible={panel_keys}, creada={clave_visible}")
        admin.screenshot(path=str(salida / "04_claves_api.png"), full_page=True)

        # ── Admin: control y limpieza ──────────────────────────────────────
        admin_estado = admin.evaluate(
            """() => ({
              rol: document.documentElement.dataset.rol,
              canWrite: window.FTTHAuth && window.FTTHAuth.canWrite ? window.FTTHAuth.canWrite() : null,
              dock: getComputedStyle(document.getElementById('object-dock-mount')).display,
            })"""
        )
        if admin_estado.get("canWrite") is not True:
            fallos.append(f"Admin debería poder escribir: {admin_estado}")
        if admin_estado.get("dock") == "none":
            fallos.append("El acceso de objetos del rail no debería ocultarse al admin")
        notas.append(f"Admin: rol={admin_estado.get('rol')} canWrite={admin_estado.get('canWrite')}")

        if usuario_id:
            borrado = admin.evaluate(
                """async (id) => {
                  const r = await fetch(`/api/auth/usuarios/${id}`, {method:'DELETE'});
                  return {ok:r.ok, status:r.status};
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
    print(f"\nOK: rol reflejado en la UI. Captura en {salida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
