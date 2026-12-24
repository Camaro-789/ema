"""E2E de las ventanas flotantes de herramientas y del lote de objetos.

Comprueba en el navegador real:
- Medir distancia abre una ventana flotante tipo linterna con el total, los
  vértices y botón de cierre; Esc retrocede el último punto y cierra al vaciar.
- Informe de área también muestra ventana activa; al cerrar el polígono aparece
  la ventana técnica "Zona delimitada" con "Ver informe de zona" y cierre/limpieza.
- Colocar objetos (uno o ilimitados) muestra el resumen del lote con cantidad,
  opciones Guardar / Cancelar / Cerrar; Cancelar retira los provisionales.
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
    pagina.wait_for_timeout(2200)


def _abrir_herramienta(pagina, clave: str) -> None:
    pagina.locator("#btn-menu-herramientas .oz-rail-trigger").click()
    pagina.wait_for_timeout(250)
    pagina.locator(f'#flyout-herramientas [data-rail-tool="{clave}"]').click()
    pagina.wait_for_timeout(300)


def _clic_mapa(pagina, x: int, y: int) -> None:
    caja = pagina.locator("#map").bounding_box()
    if not caja:
        raise RuntimeError("No se encontró el contenedor del mapa")
    pagina.mouse.click(caja["x"] + x, caja["y"] + y)
    pagina.wait_for_timeout(220)


def _texto(pagina, selector: str) -> str:
    return pagina.locator(selector).inner_text()


def _metricas_medicion(pagina) -> dict:
    return pagina.evaluate(
        """() => {
          const p = document.querySelector('[data-shell="medicion-window"]');
          if (!p) return null;
          const valores = [...p.querySelectorAll('.font-mono')].map(el => el.textContent.trim());
          return { texto: p.innerText, valores };
        }"""
    )


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8077/")
    ap.add_argument("--username", default="admin")
    ap.add_argument("--password", default="12345678")
    ap.add_argument("--out", default="docs/depuracion/popups_herramientas")
    args = ap.parse_args()

    salida = Path(args.out)
    salida.mkdir(parents=True, exist_ok=True)
    fallos: list[str] = []
    notas: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 1440, "height": 900})
        pagina = contexto.new_page()
        pageerrors: list[str] = []
        pagina.on("pageerror", lambda exc: pageerrors.append(str(exc)))

        _login(pagina, args.url, args.username, args.password)
        try:
            # ── 1. Medición: ventana flotante + Esc retrocede puntos ─────────
            _abrir_herramienta(pagina, "medir")
            if not pagina.locator('[data-shell="medicion-window"]').count():
                fallos.append("Medir distancia no abrió la ventana flotante")
            else:
                info = _metricas_medicion(pagina)
                texto = info["texto"] if info else ""
                texto_up = texto.upper()
                if "MEDICIÓN DE DISTANCIA" not in texto_up or "LONGITUD ACUMULADA" not in texto_up:
                    fallos.append(f"Ventana de medición sin título/encabezado técnico: {texto[:200]}")
                if "DETENER Y LIMPIAR" not in texto_up and "CERRAR Y LIMPIAR" not in texto_up:
                    fallos.append(f"Ventana de medición sin botón de cierre: {texto[:200]}")
                notas.append("Medición: ventana flotante abierta al activar la herramienta")

            _clic_mapa(pagina, 560, 420)
            _clic_mapa(pagina, 680, 470)
            info = _metricas_medicion(pagina)
            if not info or "2" not in info["valores"] or "0 m" in info["valores"]:
                fallos.append(f"La medición no reflejó 2 vértices/distancia: {info}")
            else:
                notas.append(f"Medición en vivo: valores={info['valores']}")

            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(250)
            info = _metricas_medicion(pagina)
            if not info or "1" not in info["valores"]:
                fallos.append(f"Escape no retrocedió el último punto de medición: {info}")
            else:
                notas.append("Escape retrocede el último punto de medición")
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(200)
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(300)
            if pagina.locator('[data-shell="medicion-window"]').count():
                fallos.append("Escape sin puntos no cerró la herramienta de medición")
            else:
                notas.append("Escape sin puntos restantes cierra la medición")

            # Finalizar con Enter y cerrar con botón.
            _abrir_herramienta(pagina, "medir")
            _clic_mapa(pagina, 560, 420)
            _clic_mapa(pagina, 680, 470)
            pagina.keyboard.press("Enter")
            pagina.wait_for_timeout(300)
            texto = _texto(pagina, '[data-shell="medicion-window"]')
            texto_up = texto.upper()
            if "FINALIZADA" not in texto_up or "CERRAR Y LIMPIAR" not in texto_up:
                fallos.append(f"Medición finalizada no muestra resultado/cierre: {texto[:220]}")
            else:
                notas.append("Medición finalizada conserva resultado y botón Cerrar y limpiar")
            pagina.locator('[data-shell="medicion-window"] [data-shell-close="true"]').click()
            pagina.wait_for_timeout(250)
            if pagina.locator('[data-shell="medicion-window"]').count():
                fallos.append("El botón cerrar no cerró la ventana de medición")

            # ── 2. Polígono: Esc retrocede; cierre muestra ventana técnica ──
            _abrir_herramienta(pagina, "informe")
            if not pagina.locator('[data-shell="zona-dibujo-window"]').count():
                fallos.append("Informe de área no abrió su ventana de delimitación")
            _clic_mapa(pagina, 540, 400)
            _clic_mapa(pagina, 640, 400)
            _clic_mapa(pagina, 640, 480)
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(250)
            texto = _texto(pagina, '[data-shell="zona-dibujo-window"]')
            if "2" not in texto:
                fallos.append(f"Escape no retrocedió el último vértice del polígono: {texto[:220]}")
            else:
                notas.append("Escape retrocede el último vértice del polígono")
            pagina.locator('[data-shell="zona-dibujo-window"] [data-shell-close="true"]').click()
            pagina.wait_for_timeout(250)
            if pagina.locator('[data-shell="zona-dibujo-window"]').count():
                fallos.append("Cerrar la delimitación no limpió/cerró la ventana")

            # Polígono válido -> Enter -> ventana técnica + botón Ver informe de zona.
            _abrir_herramienta(pagina, "informe")
            _clic_mapa(pagina, 520, 390)
            _clic_mapa(pagina, 650, 390)
            _clic_mapa(pagina, 650, 490)
            pagina.keyboard.press("Enter")
            pagina.wait_for_timeout(350)
            selector_zona = '[data-shell="informe-zona-window"]'
            if not pagina.locator(selector_zona).count():
                fallos.append("Al cerrar el polígono no apareció la ventana técnica de zona")
            else:
                texto = _texto(pagina, selector_zona)
                texto_up = texto.upper()
                for esperado in (
                    "ZONA DELIMITADA",
                    "SUPERFICIE ESTIMADA",
                    "WGS84",
                    "ÁREA GEODÉSICA",
                    "VER INFORME DE ZONA",
                    "CERRAR",
                ):
                    if esperado not in texto_up:
                        fallos.append(f"Ventana de zona sin '{esperado}': {texto[:260]}")
                notas.append("Polígono cerrado: ventana técnica con Ver informe de zona y cierre")
                pagina.locator(f'{selector_zona} [data-action="ver-informe-zona"]').click()
                pagina.wait_for_selector('[role="dialog"][aria-label="Informe"]', timeout=12000)
                notas.append("Botón Ver informe de zona abre la ventana Informe")
                pagina.locator('[role="dialog"][aria-label="Informe"] button[title^="Cerrar ventana"]').click()
                pagina.wait_for_timeout(450)
                # Al cerrar el informe, la ventana de la zona vuelve a estar disponible.
                if not pagina.locator(selector_zona).count():
                    fallos.append("La ventana de zona no reapareció al cerrar el Informe")
                else:
                    pagina.keyboard.press("Escape")
                    pagina.wait_for_timeout(300)
                    if pagina.locator(selector_zona).count():
                        fallos.append("Escape no cerró/limpió la ventana de zona finalizada")
                    else:
                        notas.append("Escape cierra y limpia la zona finalizada")

            # ── 3. Colocación de objetos: resumen Guardar/Cancelar/Cerrar ───
            tipo_id = pagina.evaluate(
                "async () => (await (await fetch('/api/tipos/poste?proyecto_id=1')).json())[0]?.id"
            )
            if not tipo_id:
                fallos.append("No hay tipo de poste para probar la colocación")
            else:
                def activar() -> None:
                    pagina.evaluate(
                        """(tid) => window.__e2eApp.mapa.activarModoColocacion('poste', tid, 'Poste E2E', '#64748b')""",
                        tipo_id,
                    )

                def colocar(x: int = 700, y: int = 440) -> None:
                    _clic_mapa(pagina, x, y)
                    pagina.wait_for_timeout(250)

                activar()
                colocar()
                selector_obj = '[data-shell="colocacion-window"]'
                if not pagina.locator(selector_obj).count():
                    fallos.append("Al colocar un objeto no apareció la ventana de resumen")
                else:
                    texto = _texto(pagina, selector_obj)
                    texto_up = texto.upper()
                    for esperado in ("OBJETOS COLOCADOS", "EN ESTA SESIÓN", "GUARDAR", "CANCELAR"):
                        if esperado not in texto_up:
                            fallos.append(f"Resumen de objetos sin '{esperado}': {texto[:240]}")
                    # Cerrar con X conserva el pendiente.
                    pagina.locator(f'{selector_obj} [data-shell-close="true"]').click()
                    pagina.wait_for_timeout(250)
                    pend = pagina.evaluate("() => window.__e2eApp.mapa.pendientesCount()")
                    if pagina.locator(selector_obj).count() or pend != 1:
                        fallos.append(f"Cerrar resumen no debe perder el pendiente: pend={pend}")
                    else:
                        notas.append("Resumen de objetos aparece tras colocar 1 objeto (modo uno a uno)")
                    # Limpiar el pendiente de la prueba anterior antes del lote ilimitado.
                    pagina.evaluate(
                        """() => {
                          const ids = (window.__e2eApp.mapa.getPendientes?.() || []).map(p => p.tempId);
                          if (ids.length) window.__e2eApp.mapa.descartarPendientes?.(ids);
                        }"""
                    )
                    pagina.wait_for_timeout(250)

                # Modo ilimitado: contador en vivo, finalizar y cancelar lote.
                pagina.evaluate("() => window.__e2eApp.mapa.setModoSimple(false)")
                activar()
                colocar(690, 430)
                colocar(760, 500)
                if not pagina.locator(selector_obj).count():
                    fallos.append("Modo ilimitado no mostró el resumen de objetos")
                else:
                    texto = _texto(pagina, selector_obj)
                    texto_up = texto.upper()
                    if "2" not in texto or "MODO ILIMITADO" not in texto_up or "FINALIZAR COLOCACIÓN" not in texto_up:
                        fallos.append(f"Resumen ilimitado incompleto: {texto[:260]}")
                    else:
                        notas.append("Modo ilimitado: resumen en vivo con contador y Finalizar colocación")
                pend_antes = pagina.evaluate("() => window.__e2eApp.mapa.pendientesCount()")
                pagina.locator(f'{selector_obj} [data-action="descartar-lote"]').click()
                pagina.wait_for_timeout(400)
                pend_despues = pagina.evaluate("() => window.__e2eApp.mapa.pendientesCount()")
                if pagina.locator(selector_obj).count() or pend_despues != 0:
                    fallos.append(f"Cancelar lote no retiró los provisionales: {pend_antes}->{pend_despues}")
                else:
                    notas.append(f"Cancelar lote retiró los objetos provisionales ({pend_antes}->0)")

                pagina.evaluate("() => window.__e2eApp.mapa.setModoSimple(true)")
                pagina.screenshot(path=str(salida / "popups_herramientas.jpg"), type="jpeg", quality=88)
        finally:
            try:
                pagina.evaluate(
                    """() => {
                      const w = window;
                      const ids = (w.FTTHMapa?.getPendientes?.() || []).map(p => p.tempId);
                      if (ids.length) w.FTTHMapa?.descartarPendientes?.(ids);
                      w.FTTHMapa?.desactivarModoColocacion?.();
                    }"""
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
    print("OK: ventanas flotantes de herramientas, Esc retrocede y resumen de colocación.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
