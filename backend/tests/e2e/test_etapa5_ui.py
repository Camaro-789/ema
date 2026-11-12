import asyncio
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
SINTETICA = BASE / "tests" / "tachira_maps_test.db"

def puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]

def arrancar(puerto: int):
    entorno = dict(os.environ)
    entorno["DATABASE_URL"] = f"sqlite:///{SINTETICA}"
    entorno["PYTHONIOENCODING"] = "utf-8"
    proceso = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
         "--port", str(puerto), "--log-level", "warning"],
        cwd=str(BASE), env=entorno, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
    )
    import httpx
    for _ in range(60):
        try:
            if httpx.get(f"http://127.0.0.1:{puerto}/api/health", timeout=1).status_code == 200:
                return proceso
        except Exception:
            time.sleep(0.5)
    proceso.kill()
    raise RuntimeError("la app no arrancó")

async def test_ui_carga_y_apertura_elementos():
    puerto = puerto_libre()
    proceso = arrancar(puerto)
    url = f"http://127.0.0.1:{puerto}/"
    errores_consola = []
    
    try:
        from playwright.async_api import async_playwright
        async with async_playwright() as p:
            navegador = await p.chromium.launch(channel="msedge")
            pagina = await navegador.new_page()
            pagina.on("console", lambda m: errores_consola.append(m.text) if m.type == "error" else None)
            
            # 1. Carga de página
            await pagina.goto(url, wait_until="load", timeout=60000)
            
            # 2. Muestra el mapa
            await pagina.wait_for_selector(".maplibregl-canvas", timeout=15000)
            
            # 3. Obtener elementos para probar apertura
            elementos = await pagina.evaluate(
                "async () => (await (await fetch('/api/elementos/todos?proyecto_id=1')).json()).features"
            )
            caja = next((f['properties']['id'] for f in elementos if f['properties'].get('categoria') == 'cajanap'), None)
            manga = next((f['properties']['id'] for f in elementos if f['properties'].get('categoria') == 'manga'), None)
            armario = next((f['properties']['id'] for f in elementos if f['properties'].get('categoria') == 'armario'), None)
            
            # 4. Abrir Caja NAP (motor nativo)
            if caja:
                await pagina.evaluate(f"() => window.FTTHPopPapel.abrir({caja}, {{ categoria: 'cajanap' }})")
                await pagina.wait_for_selector("#pop-papel-modal:not(.hidden)", timeout=15000)
                await pagina.wait_for_timeout(500)
                await pagina.evaluate("() => window.FTTHPopPapel.cerrar()")
                await pagina.wait_for_timeout(300)
            
            # 5. Abrir Manga (motor nativo compartido)
            if manga:
                await pagina.evaluate(f"() => window.FTTHPopPapel.abrir({manga}, {{ categoria: 'manga' }})")
                await pagina.wait_for_selector("#pop-papel-modal:not(.hidden)", timeout=15000)
                await pagina.wait_for_timeout(500)
                await pagina.evaluate("() => window.FTTHPopPapel.cerrar()")
                await pagina.wait_for_timeout(300)
            
            # 6. Abrir Armario (por iframe v25)
            if armario:
                await pagina.evaluate(f"() => window.FTTHPopPapel.abrir({armario}, {{ categoria: 'armario' }})")
                await pagina.wait_for_selector("#pop-papel-modal:not(.hidden) iframe.pop-paper-v25-frame", timeout=15000)
                await pagina.wait_for_timeout(1000)
                iframe_count = await pagina.locator("iframe.pop-paper-v25-frame").count()
                assert iframe_count == 1, "Debe existir un iframe para el armario"
                await pagina.evaluate("() => window.FTTHPopPapel.cerrar()")
                await pagina.wait_for_timeout(300)

            await navegador.close()
    finally:
        proceso.terminate()
        try:
            proceso.wait(timeout=5)
        except Exception:
            proceso.kill()

if __name__ == "__main__":
    asyncio.run(test_ui_carga_y_apertura_elementos())
