"""E2E de la barra lateral izquierda unificada (rail por clic).

Comprueba en el navegador:
- Estructura accesible: accesos directos son <button>, los grupos tienen
  disparador <button> con aria-haspopup/aria-expanded/aria-controls.
- Hover: en accesos directos solo muestra tooltip; en grupos abre el flyout
  con hover-intent, se mantiene al entrar al panel y cierra al salir.
- Clic: accesos directos abren su modulo; en grupos fija la vista previa o
  abre/cierra el flyout; clic fuera o Escape cierran.
- Teclado: Enter/Espacio activan, flechas navegan, Escape devuelve el foco.
- Estado activo (.active + aria-current) sigue a las ventanas abiertas y al
  panel de Capas visible.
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
    pagina.wait_for_timeout(2500)


def _estado(pagina) -> dict:
    return pagina.evaluate(
        """() => {
          const items = [...document.querySelectorAll('#sidebar-navy .oz-rail-item')];
          return {
            visibles: Object.fromEntries(items
              .filter(i => i.hasAttribute('data-rail-flyout'))
              .map(i => {
                const p = i.querySelector('.oz-flyout-panel');
                const t = i.querySelector('.oz-rail-trigger');
                return [i.dataset.rail, {
                  display: p ? getComputedStyle(p).display : null,
                  open: i.classList.contains('open'),
                  expanded: t ? t.getAttribute('aria-expanded') : null,
                }];
              })),
            abiertos: items.filter(i => i.classList.contains('open')).map(i => i.dataset.rail),
            activos: items.filter(i => i.classList.contains('active')).map(i => i.dataset.rail),
          };
        }"""
    )


def _flyout_visible(estado: dict, clave: str) -> bool:
    info = estado["visibles"].get(clave) or {}
    return info.get("display") != "none" and bool(info.get("open")) and info.get("expanded") == "true"


def _texto_islas(pagina) -> str:
    return pagina.evaluate(
        "() => (document.querySelector('#shadcn-islands-root')?.innerText || '')"
    )


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8077/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/sidebar_menu")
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
        pagina.on(
            "console",
            lambda m: consola.append(m.text)
            if m.type == "error" and "failed to load resource" not in m.text.lower()
            else None,
        )
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))
        _login(pagina, args.url, args.username, args.password)
        consola.clear()
        pageerrors.clear()

        # "Tipos de Objetos" puede estar en el flyout legacy o en la isla React
        # LeftRailIsland (#left-rail-types-mount).
        tipos_react = pagina.locator('#left-rail-types-mount button[aria-label="Tipos de Objetos"]').count() > 0

        # 1. Estructura: accesos directos = button; grupos = trigger button + panel.
        estructura = pagina.evaluate(
            """() => {
              const items = [...document.querySelectorAll('#sidebar-navy .oz-rail-item')];
              return items.map(i => {
                const t = i.querySelector('.oz-rail-trigger');
                const panel = i.querySelector('.oz-flyout-panel');
                return {
                  rail: i.dataset.rail || null,
                  tag: i.tagName,
                  flyout: i.hasAttribute('data-rail-flyout'),
                  triggerTag: t ? t.tagName : null,
                  triggerLabel: t ? (t.getAttribute('aria-label') || '') : '',
                  expanded: t ? t.getAttribute('aria-expanded') : null,
                  controls: t ? t.getAttribute('aria-controls') : null,
                  panelExiste: panel ? !!panel.id : false,
                  action: i.dataset.action || null,
                };
              });
            }"""
        )
        esperados = {
            "dashboard", "clientes", "reportes", "operaciones", "olt",
            "tipos", "personalizacion", "capas", "insumos",
        }
        claves = {e.get("rail") for e in estructura}
        if claves != esperados:
            fallos.append(f"Accesos del rail inesperados: {sorted(x for x in claves if x)}")
        dock_info = pagina.evaluate(
            """() => {
              const dock = document.getElementById('map-tools-dock');
              const sidebar = document.getElementById('sidebar-navy');
              return {
                existe: Boolean(dock),
                fueraDeSidebar: Boolean(dock && sidebar && !sidebar.contains(dock)),
                botones: dock ? dock.querySelectorAll('[data-dock-item]').length : 0,
              };
            }"""
        )
        if not dock_info["existe"] or not dock_info["fueraDeSidebar"] or dock_info["botones"] != 3:
            fallos.append(f"MapToolsDock fuera de #sidebar-navy inesperado: {dock_info}")
        else:
            notas.append("MapToolsDock: 3 botones fuera de #sidebar-navy")
        for e in estructura:
            if e["flyout"]:
                if e["triggerTag"] != "BUTTON" or e["expanded"] != "false" or not e["controls"] or not e["panelExiste"]:
                    fallos.append(f"Grupo {e['rail']} sin trigger/aria correctos: {e}")
            else:
                if e["tag"] != "BUTTON" or not e["action"]:
                    fallos.append(f"Acceso directo {e['rail']} no es button con data-action: {e}")
        notas.append(f"Estructura: {len(estructura)} accesos, {sum(1 for e in estructura if e['flyout'])} grupos con flyout")

        def texto_visible() -> str:
            return _texto_islas(pagina).upper()

        # 2. Hover en acceso directo: solo tooltip, nunca abre el modulo.
        pagina.locator('[data-rail="dashboard"]').hover()
        pagina.wait_for_timeout(350)
        tooltip = pagina.evaluate(
            """() => {
              const item = document.querySelector('[data-rail="dashboard"]');
              const tip = item.querySelector('.oz-simple-tooltip');
              const ir = item.getBoundingClientRect();
              const tr = tip ? tip.getBoundingClientRect() : null;
              return {
                display: tip ? getComputedStyle(tip).display : null,
                desfase: tr ? Math.abs(tr.top - (ir.top + 4)) : null,
              };
            }"""
        )
        if tooltip.get("display") != "block":
            fallos.append(f"El tooltip de Dashboard no aparece en hover: {tooltip}")
        elif tooltip.get("desfase") is not None and tooltip["desfase"] > 12:
            fallos.append(f"El tooltip no queda junto al icono: {tooltip}")
        if "Dashboard de Infraestructura" in _texto_islas(pagina):
            fallos.append("Dashboard se abrio solo con hover")
        pagina.mouse.move(900, 300)
        pagina.wait_for_timeout(300)

        # 2b. Hover-intent en grupo: despliega el flyout, no abre el modulo.
        if tipos_react:
            trigger_react = pagina.locator('#left-rail-types-mount button[aria-label="Tipos de Objetos"]')
            opcion_poste = pagina.locator('#left-rail-types-mount button').filter(has_text="Poste").first
            trigger_react.hover()
            pagina.wait_for_timeout(500)
            if not opcion_poste.is_visible():
                fallos.append("El hover-intent no desplego el menu React de Tipos")
            if "CATÁLOGO DE TIPOS DE OBJETOS" in texto_visible():
                fallos.append("El hover sobre Tipos abrio el modulo en vez de solo el flyout")
            opcion_poste.hover()
            pagina.wait_for_timeout(350)
            if not opcion_poste.is_visible():
                fallos.append("El menu React de Tipos se cerro al mover el cursor hacia el panel")
            pagina.mouse.move(900, 300)
            pagina.wait_for_timeout(500)
            if opcion_poste.is_visible():
                fallos.append("El menu React de Tipos no cerro al salir el cursor")
            notas.append("Hover: tooltip en accesos directos; menu React de Tipos abre al entrar y cierra al salir")
        else:
            pagina.locator('#btn-menu-tipos .oz-rail-trigger').hover()
            pagina.wait_for_timeout(450)
            est = _estado(pagina)
            if not _flyout_visible(est, "tipos"):
                fallos.append(f"El hover-intent no desplego Tipos: {est['visibles'].get('tipos')}")
            if "CATÁLOGO DE TIPOS DE OBJETOS" in texto_visible():
                fallos.append("El hover sobre Tipos abrio el modulo en vez de solo el flyout")
            # Entrar al panel con el cursor debe mantenerlo abierto.
            pagina.locator('#flyout-tipos .sub-tipo-btn[data-clave="poste"]').hover()
            pagina.wait_for_timeout(350)
            if not _flyout_visible(_estado(pagina), "tipos"):
                fallos.append("El flyout se cerro al mover el cursor hacia el panel")
            # Salir al mapa lo cierra tras el pequeno retardo.
            pagina.mouse.move(900, 300)
            pagina.wait_for_timeout(500)
            est = _estado(pagina)
            if _flyout_visible(est, "tipos") or est["abiertos"]:
                fallos.append(f"El flyout de hover no cerro al salir el cursor: {est['abiertos']}")
            notas.append("Hover: tooltip en accesos directos; hover-intent abre flyout, se mantiene al entrar al panel y cierra al salir")

        # 3. El clic fija la vista previa abierta por hover y un segundo clic cierra.
        if tipos_react:
            # En la variante React los grupos Personalizacion/Capas siguen en el
            # controlador legacy; comprobamos apertura exclusiva y cierre fuera.
            pagina.locator('#btn-menu-personalizacion .oz-rail-trigger').click()
            pagina.wait_for_timeout(200)
            if not _flyout_visible(_estado(pagina), "personalizacion"):
                fallos.append("Personalizacion no abrio su flyout con clic")
            pagina.locator('#btn-menu-capas .oz-rail-trigger').click()
            pagina.wait_for_timeout(200)
            est = _estado(pagina)
            if _flyout_visible(est, "personalizacion") or not _flyout_visible(est, "capas"):
                fallos.append(f"Cambio de grupo no dejo solo Capas abierto: {est['visibles']}")
            pagina.locator("#map").click(position={"x": 420, "y": 300})
            pagina.wait_for_timeout(250)
            est = _estado(pagina)
            if _flyout_visible(est, "capas") or est["abiertos"]:
                fallos.append(f"Clic fuera no cerro el flyout: {est['abiertos']}")
        else:
            trigger_tipos = pagina.locator('#btn-menu-tipos .oz-rail-trigger')
            trigger_tipos.hover()
            pagina.wait_for_timeout(400)
            if not _flyout_visible(_estado(pagina), "tipos"):
                fallos.append("Repeticion hover-intent no abrio Tipos")
            trigger_tipos.click()
            pagina.wait_for_timeout(180)
            est = _estado(pagina)
            if not _flyout_visible(est, "tipos"):
                fallos.append(f"El clic sobre la vista previa cerro el flyout en vez de fijarlo: {est['visibles'].get('tipos')}")
            if any(_flyout_visible(est, k) for k in ("personalizacion", "capas")):
                fallos.append("Se abrio mas de un flyout a la vez")
            pagina.screenshot(path=str(salida / "01_rail_flyout_tipos.jpg"), type="jpeg", quality=88)

            pagina.mouse.move(900, 300)
            pagina.wait_for_timeout(450)
            if not _flyout_visible(_estado(pagina), "tipos"):
                fallos.append("El flyout fijado con clic se cerro al salir el cursor")
            trigger_tipos.click()
            pagina.wait_for_timeout(200)
            est = _estado(pagina)
            if _flyout_visible(est, "tipos") or est["visibles"]["tipos"]["expanded"] != "false":
                fallos.append(f"Segundo clic no cerro el flyout de Tipos: {est['visibles'].get('tipos')}")

            # Cambiar de grupo: solo uno abierto.
            pagina.locator('#btn-menu-tipos .oz-rail-trigger').click()
            pagina.wait_for_timeout(150)
            pagina.locator('#btn-menu-personalizacion .oz-rail-trigger').click()
            pagina.wait_for_timeout(200)
            est = _estado(pagina)
            if _flyout_visible(est, "tipos") or not _flyout_visible(est, "personalizacion"):
                fallos.append(f"Cambio de grupo no dejo solo Personalizacion abierto: {est['visibles']}")

            # Clic fuera: cierra.
            pagina.locator("#map").click(position={"x": 420, "y": 300})
            pagina.wait_for_timeout(250)
            est = _estado(pagina)
            if _flyout_visible(est, "personalizacion") or est["abiertos"]:
                fallos.append(f"Clic fuera no cerro el flyout: {est['abiertos']}")
        notas.append("Clic: abre/cierra grupos, uno solo a la vez, clic fuera cierra")

        # 4. Teclado: Enter abre, flecha entra, Escape cierra y devuelve foco.
        trigger = pagina.locator('#btn-menu-personalizacion .oz-rail-trigger')
        trigger.focus()
        pagina.keyboard.press("Enter")
        pagina.wait_for_timeout(250)
        est = _estado(pagina)
        if not _flyout_visible(est, "personalizacion"):
            fallos.append("Enter en el trigger no abrio el flyout de Personalizacion")
        pagina.keyboard.press("ArrowDown")
        pagina.wait_for_timeout(120)
        foco = pagina.evaluate(
            """() => {
              const a = document.activeElement;
              return {
                clase: a ? a.className : '',
                texto: a ? (a.closest('.oz-flyout-panel') ? a.textContent.trim() : '') : '',
              };
            }"""
        )
        if "oz-flyout-link" not in str(foco.get("clase")):
            fallos.append(f"ArrowDown no llevo el foco a una opcion del flyout: {foco}")
        pagina.keyboard.press("Escape")
        pagina.wait_for_timeout(200)
        est = _estado(pagina)
        foco_tras = pagina.evaluate(
            "() => !!(document.activeElement && document.activeElement.closest('#btn-menu-personalizacion'))"
        )
        if _flyout_visible(est, "personalizacion") or not foco_tras:
            fallos.append(f"Escape no cerro el flyout y devolvio foco al trigger: visible={_flyout_visible(est, 'personalizacion')} foco={foco_tras}")
        else:
            notas.append(f"Teclado: Enter abre, flecha entra ({foco.get('texto')}), Escape cierra y devuelve foco")

        # Navegacion con flechas entre items del rail.
        pagina.locator('[data-rail="dashboard"]').focus()
        pagina.keyboard.press("ArrowDown")
        siguiente = pagina.evaluate(
            "() => document.activeElement?.closest('.oz-rail-item')?.dataset.rail || null"
        )
        if siguiente != "clientes":
            fallos.append(f"ArrowDown en el rail no paso de dashboard a clientes: {siguiente}")

        # 5. Accesos directos: cada uno abre su modulo, marca activo y cierra.
        modulos = [
            ("dashboard", "Dashboard de Infraestructura", "closeDashboard"),
            ("clientes", "Clientes / Abonados", "closeClientes"),
            ("reportes", "Reportes de Red", "closeReportes"),
            ("operaciones", "Operaciones de campo", "closeOperaciones"),
            ("olt", "OLT / ONT", "closeOlt"),
        ]
        for clave, titulo, cierre in modulos:
            pagina.locator(f'[data-rail="{clave}"]').click()
            pagina.wait_for_timeout(650)
            est = _estado(pagina)
            if clave not in est["activos"]:
                fallos.append(f"{clave} no quedo activo tras abrir su modulo: {est['activos']}")
            if titulo.upper() not in texto_visible():
                fallos.append(f"{clave} no abrio la isla esperada ('{titulo}')")
            pagina.evaluate(f"() => window.__e2eApp.ui?.{cierre}?.()")
            pagina.wait_for_timeout(300)
            est = _estado(pagina)
            if clave in est["activos"]:
                fallos.append(f"{clave} siguio activo tras cerrar su modulo: {est['activos']}")
        notas.append("Accesos directos: abren su isla, marcan activo y lo limpian al cerrar")

        # 6. Tipos: abrir flyout -> elegir opcion -> abre modulo y cierra flyout.
        if tipos_react:
            pagina.locator('#left-rail-types-mount button[aria-label="Tipos de Objetos"]').click()
            pagina.wait_for_timeout(250)
            pagina.locator('#left-rail-types-mount button').filter(has_text="Poste").first.click()
            pagina.wait_for_timeout(800)
            if "CATÁLOGO DE TIPOS DE OBJETOS" not in texto_visible():
                fallos.append("Elegir Poste no abrio la isla del catalogo de Tipos")
            pagina.evaluate("() => window.__e2eApp.ui?.closeTipos?.()")
            pagina.wait_for_timeout(300)
            if "CATÁLOGO DE TIPOS DE OBJETOS" in texto_visible():
                fallos.append("Tipos siguio visible tras cerrar el catalogo")
            notas.append("Tipos (React): elegir Poste abre el catalogo y closeTipos lo cierra")
        else:
            pagina.locator('#btn-menu-tipos .oz-rail-trigger').click()
            pagina.wait_for_timeout(200)
            pagina.locator('.sub-tipo-btn[data-clave="poste"]').click()
            pagina.wait_for_timeout(800)
            est = _estado(pagina)
            if _flyout_visible(est, "tipos"):
                fallos.append("Elegir Poste no cerro el flyout de Tipos")
            if "tipos" not in est["activos"]:
                fallos.append(f"Tipos no quedo activo con la isla abierta: {est['activos']}")
            if "CATÁLOGO DE TIPOS DE OBJETOS" not in texto_visible():
                fallos.append("Elegir Poste no abrio la isla del catalogo de Tipos")
            pagina.evaluate("() => window.__e2eApp.ui?.closeTipos?.()")
            pagina.wait_for_timeout(300)
            if "tipos" in _estado(pagina)["activos"]:
                fallos.append("Tipos siguio activo tras cerrar el catalogo")

        # 7. Personalizacion: abrir flyout -> elegir opcion -> abre modulo.
        pagina.locator('#btn-menu-personalizacion .oz-rail-trigger').click()
        pagina.wait_for_timeout(200)
        pagina.locator('[data-action="personalizacion-colores"]').click()
        pagina.wait_for_timeout(800)
        est = _estado(pagina)
        if _flyout_visible(est, "personalizacion"):
            fallos.append("Elegir Colores de Cables no cerro el flyout de Personalizacion")
        if "personalizacion" not in est["activos"]:
            fallos.append(f"Personalizacion no quedo activa: {est['activos']}")
        if "PERSONALIZACIÓN DE RED" not in texto_visible():
            fallos.append("Elegir Colores de Cables no abrio la isla de Personalizacion")
        pagina.screenshot(path=str(salida / "02_rail_personalizacion.jpg"), type="jpeg", quality=88)
        pagina.evaluate("() => window.__e2eApp.ui?.closePersonalizacion?.()")
        pagina.wait_for_timeout(300)
        if "personalizacion" in _estado(pagina)["activos"]:
            fallos.append("Personalizacion siguio activa tras cerrar su isla")

        # 8. Capas: toggle del panel derecho y estado activo sincronizado.
        # Clientes/Reportes ocultan el panel al abrirse; partimos de un estado
        # conocido (visible) usando el propio control del rail.
        if pagina.evaluate("() => document.getElementById('folders-panel').classList.contains('hidden')"):
            pagina.locator('#btn-menu-capas .oz-rail-trigger').click()
            pagina.wait_for_timeout(150)
            pagina.locator('[data-action="carpetas"]').click()
            pagina.wait_for_timeout(300)
        est = _estado(pagina)
        if "capas" not in est["activos"]:
            fallos.append(f"Capas deberia estar activo con el panel visible: {est['activos']}")
        pagina.locator('#btn-menu-capas .oz-rail-trigger').click()
        pagina.wait_for_timeout(200)
        if not _flyout_visible(_estado(pagina), "capas"):
            fallos.append("Capas no desplego su flyout con clic")
        pagina.locator('[data-action="carpetas"]').click()
        pagina.wait_for_timeout(350)
        est = _estado(pagina)
        oculto = pagina.evaluate("() => document.getElementById('folders-panel').classList.contains('hidden')")
        if not oculto or _flyout_visible(est, "capas") or "capas" in est["activos"]:
            fallos.append(f"Capas no oculto panel/cerro flyout/limpio activo: oculto={oculto} est={est}")
        pagina.locator('#btn-menu-capas .oz-rail-trigger').click()
        pagina.wait_for_timeout(150)
        pagina.locator('[data-action="carpetas"]').click()
        pagina.wait_for_timeout(350)
        est = _estado(pagina)
        visible = pagina.evaluate("() => !document.getElementById('folders-panel').classList.contains('hidden')")
        if not visible or "capas" not in est["activos"]:
            fallos.append(f"Capas no restauro panel/activo: visible={visible} activos={est['activos']}")
        else:
            notas.append("Capas: despliegue por clic y activo ligado a la visibilidad del panel")

        if consola:
            fallos.extend(f"console.error: {t[:200]}" for t in consola[:5])
        if pageerrors:
            fallos.extend(f"pageerror: {t[:200]}" for t in pageerrors[:5])
        navegador.close()

    print("\n".join(notas))
    if fallos:
        print("\nFALLOS:")
        print("\n".join(f"- {f}" for f in fallos))
        return 1
    print("OK: barra lateral unificada (clic, teclado, hover, activo).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
