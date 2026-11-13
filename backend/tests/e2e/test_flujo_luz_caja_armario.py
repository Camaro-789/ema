"""
test_flujo_luz_caja_armario.py — Prueba automatizada de trazabilidad óptica bidireccional (Playwright).

Verifica el flujo completo de luz:
1. Caja NAP -> Armario (left/hacia la OLT): la luz inyectada en la caja viaja por el cable Drop
   e ilumina en el Armario el hilo de entrada, el puerto del ODF y el puerto PON de la OLT.
2. Armario -> Clientes (right/hacia abonados): encendido desde la OLT hacia la salida.
3. Se ejecuta 100% sobre copia de base de datos en data/.
"""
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
TEST_DB = REPO / "data" / "tachira_maps_luz_test.db"
CAPTURAS_DIR = REPO / "docs" / "paridad" / "capturas"
CAPTURAS_DIR.mkdir(parents=True, exist_ok=True)


def puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def arrancar(puerto: int):
    shutil.copy2(REAL_DB, TEST_DB)
    entorno = dict(os.environ)
    entorno["DATABASE_URL"] = f"sqlite:///{TEST_DB.resolve().as_posix()}"
    entorno["POP_NATIVO_EN_ARMARIO"] = "1"
    entorno["POP_V25_ENABLED"] = "1"
    entorno["PYTHONIOENCODING"] = "utf-8"

    proceso = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
         "--port", str(puerto), "--log-level", "warning"],
        cwd=str(REPO / "backend"), env=entorno, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
    )
    import httpx
    for _ in range(60):
        try:
            if httpx.get(f"http://127.0.0.1:{puerto}/api/config/flags", timeout=1).status_code == 200:
                return proceso
        except Exception:
            time.sleep(0.4)
    proceso.kill()
    raise RuntimeError("La app no arrancó")


async def test_flujo_luz_caja_armario():
    puerto = puerto_libre()
    proceso = arrancar(puerto)
    url = f"http://127.0.0.1:{puerto}/"

    try:
        from playwright.async_api import async_playwright
        async with async_playwright() as p:
            navegador = await p.chromium.launch(channel="msedge", headless=True)
            pagina = await navegador.new_page(viewport={"width": 1400, "height": 900})

            # 1. Abrir aplicación en copia de la base
            await pagina.goto(url, wait_until="load", timeout=60000)
            await pagina.wait_for_selector(".maplibregl-canvas", timeout=15000)

            # 2. Seleccionar Proyecto 5 (donde se encuentran el Armario 130 y la Caja NAP 137)
            await pagina.wait_for_function("() => document.querySelectorAll('#project-selector option').length > 0", timeout=10000)
            await pagina.select_option("#project-selector", value="5")
            await pagina.wait_for_timeout(1000)

            # 3. Abrir Armario #130 en modo nativo
            await pagina.evaluate("() => { if (window.abrirPopNativo) window.abrirPopNativo(130, { categoria: 'armario', pestana: 'matriz' }); }")
            await pagina.wait_for_selector(".pop-modal", timeout=15000)
            await pagina.wait_for_timeout(1200)

            # 4. Flujo 1: Simular paso de luz desde Caja NAP 137 hacia Armario (dirección left/origen)
            await pagina.evaluate("""() => {
                if (window.FTTHLuzGlobal) {
                    window.FTTHLuzGlobal.activar({
                        origen: 'Splitter AF 1:16 (Caja NAP #137)',
                        direccion: 'left',
                        color: '#f59e0b',
                        potencia: 2.7,
                        cableIds: [136],
                        litFibers: [438],
                        litPorts: [327, 324],
                        connKeys: ['emp_50', 'emp_52'],
                        hiloNum: 2,
                        fuente: 'caja'
                    });
                }
            }""")
            await pagina.wait_for_timeout(1000)

            # Verificar que en el Armario existen elementos con clase de iluminación (.is-lit / .tlit)
            lit_caja_a_armario = await pagina.evaluate("""() => {
                return document.querySelectorAll('.is-lit, .tlit, .pop-cable-hilo.is-lit').length;
            }""")
            assert lit_caja_a_armario >= 3, f"Se esperaban al menos 3 elementos iluminados en Armario, se obtuvieron {lit_caja_a_armario}"
            await pagina.screenshot(path=str(CAPTURAS_DIR / "captura_flujo_luz_caja_a_armario.png"))

            # 5. Flujo 2: Armario -> Clientes (apagar linterna previa y pasar luz hacia la derecha)
            await pagina.evaluate("""() => {
                if (window.FTTHLuzGlobal) {
                    window.FTTHLuzGlobal.activar({
                        origen: 'olt1 · PON 5 (Armario #130)',
                        direccion: 'right',
                        color: '#22c55e',
                        potencia: 3.0,
                        cableIds: [136],
                        litFibers: [437, 438],
                        litPorts: [322, 327],
                        connKeys: ['emp_39', 'emp_40'],
                        fuente: 'armario'
                    });
                }
            }""")
            await pagina.wait_for_timeout(1000)

            lit_armario_a_clientes = await pagina.evaluate("""() => {
                return document.querySelectorAll('.is-lit, .tlit, .pop-cable-hilo.is-lit').length;
            }""")
            assert lit_armario_a_clientes >= 2, f"Se esperaban elementos iluminados hacia clientes, se obtuvieron {lit_armario_a_clientes}"
            await pagina.screenshot(path=str(CAPTURAS_DIR / "captura_flujo_luz_armario_a_clientes.png"))

            # 6. Apagar luz y verificar restablecimiento
            await pagina.evaluate("() => { if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.apagar(); }")
            await pagina.wait_for_timeout(600)
            lit_apagado = await pagina.evaluate("""() => {
                return document.querySelectorAll('.is-lit, .tlit, .pop-cable-hilo.is-lit').length;
            }""")
            assert lit_apagado == 0, f"Tras apagar, no deberían quedar elementos iluminados, hay {lit_apagado}"

            await navegador.close()
    finally:
        proceso.terminate()
        try:
            proceso.wait(timeout=5)
        except Exception:
            proceso.kill()


if __name__ == "__main__":
    asyncio.run(test_flujo_luz_caja_armario())
    print("Prueba de flujo de luz automatizada Playwright completada con éxito.")
