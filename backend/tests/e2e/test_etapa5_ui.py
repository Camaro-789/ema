import asyncio
import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
REAL_DB = REPO / "backend" / "tachira_maps.db"
TEST_DB = REPO / "data" / "tachira_maps_playwright_test.db"
INFORME_DIR = REPO / "docs" / "informe"
INFORME_DIR.mkdir(parents=True, exist_ok=True)

def puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]

def arrancar(puerto: int):
    shutil.copy2(REAL_DB, TEST_DB)
    entorno = dict(os.environ)
    entorno["DATABASE_URL"] = f"sqlite:///{TEST_DB.resolve().as_posix()}"
    entorno["PYTHONIOENCODING"] = "utf-8"
    proceso = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
         "--port", str(puerto), "--log-level", "warning"],
        cwd=str(REPO / "backend"), env=entorno, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
    )
    import httpx
    for _ in range(60):
        try:
            if httpx.get(f"http://127.0.0.1:{puerto}/api/health", timeout=1).status_code == 200:
                return proceso
        except Exception:
            time.sleep(0.5)
    proceso.kill()
    raise RuntimeError("La app no arrancó")

async def test_ui_completo():
    puerto = puerto_libre()
    proceso = arrancar(puerto)
    url = f"http://127.0.0.1:{puerto}/"
    errores_consola = []

    try:
        from playwright.async_api import async_playwright
        async with async_playwright() as p:
            navegador = await p.chromium.launch(channel="msedge")
            pagina = await navegador.new_page(viewport={"width": 1400, "height": 900})
            pagina.on("console", lambda m: errores_consola.append(m.text) if m.type == "error" else None)

            # 1. Abrir la app
            await pagina.goto(url, wait_until="load", timeout=60000)
            await pagina.wait_for_selector(".maplibregl-canvas", timeout=15000)

            # 2. Ver lista de proyectos
            await pagina.wait_for_function("() => document.querySelectorAll('#project-selector option').length > 0", timeout=10000)
            options = await pagina.evaluate(
                "() => Array.from(document.querySelectorAll('#project-selector option')).map(o => ({ id: o.value, text: o.textContent }))"
            )
            assert len(options) >= 1, "Debe haber proyectos en el selector"
            await pagina.screenshot(path=str(INFORME_DIR / "01_lista_proyectos.png"))

            # 3. Crear proyecto nuevo
            nuevo_nombre = "Proyecto Playwright Test"
            async def handle_dialog(dialog):
                await dialog.accept(nuevo_nombre)
            pagina.on("dialog", lambda d: asyncio.create_task(handle_dialog(d)))
            await pagina.click("#btn-new-project")
            await pagina.wait_for_timeout(1500)
            await pagina.screenshot(path=str(INFORME_DIR / "02_proyecto_creado.png"))

            # 4. Abrir proyecto existente
            await pagina.select_option("#project-selector", value="4")
            await pagina.wait_for_timeout(1000)
            await pagina.screenshot(path=str(INFORME_DIR / "03_proyecto_abierto.png"))

            # 5. Catálogo de tipos de objetos
            await pagina.evaluate("() => FTTHTipos.abrirTipo('armario')")
            await pagina.wait_for_selector("#ftth-tipos-modal:not(.hidden)", timeout=10000)
            await pagina.wait_for_timeout(1000)
            await pagina.screenshot(path=str(INFORME_DIR / "04_catalogo_tipos.png"))
            await pagina.evaluate("() => FTTHTipos.closeModal()")
            await pagina.wait_for_timeout(500)

            # 6. Abrir Caja NAP (ID 137)
            await pagina.evaluate("() => window.FTTHPopPapel.abrir(137, { categoria: 'cajanap' })")
            await pagina.wait_for_selector("#pop-papel-modal:not(.hidden)", timeout=15000)
            await pagina.wait_for_timeout(1000)
            await pagina.screenshot(path=str(INFORME_DIR / "05_caja_nap.png"))
            await pagina.evaluate("() => window.FTTHPopPapel.cerrar()")
            await pagina.wait_for_timeout(400)

            # 7. Abrir Manga (ID 144)
            await pagina.evaluate("() => window.FTTHPopPapel.abrir(144, { categoria: 'manga' })")
            await pagina.wait_for_selector("#pop-papel-modal:not(.hidden)", timeout=15000)
            await pagina.wait_for_timeout(1000)
            await pagina.screenshot(path=str(INFORME_DIR / "06_manga.png"))
            await pagina.evaluate("() => window.FTTHPopPapel.cerrar()")
            await pagina.wait_for_timeout(400)

            # 8. Abrir Armario (ID 97)
            await pagina.evaluate("() => window.FTTHPopPapel.abrir(97, { categoria: 'armario' })")
            await pagina.wait_for_selector("#pop-papel-modal:not(.hidden) iframe.pop-paper-v25-frame", timeout=15000)
            await pagina.wait_for_timeout(1500)
            await pagina.screenshot(path=str(INFORME_DIR / "07_armario_iframe.png"))
            await pagina.evaluate("() => window.FTTHPopPapel.cerrar()")
            await pagina.wait_for_timeout(400)

            await navegador.close()
    finally:
        proceso.terminate()
        try:
            proceso.wait(timeout=5)
        except Exception:
            proceso.kill()

if __name__ == "__main__":
    asyncio.run(test_ui_completo())
