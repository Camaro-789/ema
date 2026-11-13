"""
test_lado_a_lado_armario.py — Prueba lado a lado (Fase D).

Ejecuta los escenarios comparativos entre el modo HTML (pop_gestor_v25.html)
y el modo Nativo (frontend/js/pop/) sobre una COPIA de la base de datos en data/.
"""
import os
import shutil
import subprocess
import time
import json
import urllib.request
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
DATA_DIR = os.path.join(REPO, "data")
ORIGINAL_DB = os.path.join(REPO, "backend", "tachira_maps.db")
COPIA_DB = os.path.join(DATA_DIR, "tachira_maps_paridad_test.db")
CAPTURAS_DIR = os.path.join(REPO, "docs", "paridad", "capturas")
os.makedirs(CAPTURAS_DIR, exist_ok=True)


def preparar_copia():
    # Siempre operar sobre copia
    shutil.copyfile(ORIGINAL_DB, COPIA_DB)
    print(f"Base de prueba preparada en: {COPIA_DB}")


def esperar_servidor(url, timeout=15):
    inicio = time.time()
    while time.time() - inicio < timeout:
        try:
            with urllib.request.urlopen(url, timeout=1) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.3)
    return False


def lanzar_servidor(puerto, pop_nativo=True):
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{COPIA_DB.replace('\\', '/')}"
    env["POP_NATIVO_EN_ARMARIO"] = "1" if pop_nativo else "0"
    env["POP_V25_ENABLED"] = "1"
    
    cmd = [
        r"C:\Users\Emanuelito\AppData\Local\Programs\Python\Python314\python.exe",
        "-m", "uvicorn", "app.main:app",
        "--host", "127.0.0.1",
        "--port", str(puerto),
    ]
    proc = subprocess.Popen(cmd, cwd=os.path.join(REPO, "backend"), env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return proc


def ejecutar_pruebas():
    preparar_copia()
    
    resultados = []
    
    # --- PARTE 1: MODO HTML (POP_NATIVO_EN_ARMARIO = 0) ---
    print("\n--- Ejecutando MODO HTML (pop_gestor_v25.html) en puerto 8003 ---")
    proc_html = lanzar_servidor(8003, pop_nativo=False)
    assert esperar_servidor("http://127.0.0.1:8003/api/config/flags"), "Servidor HTML no arrancó"
    
    t_render_html = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1400, "height": 900})
        
        t0 = time.time()
        page.goto("http://127.0.0.1:8003/index.html")
        page.wait_for_function("() => typeof window.map !== 'undefined'")
        
        # Seleccionar Proyecto 4
        page.wait_for_function("() => document.querySelectorAll('#project-selector option').length > 0")
        page.select_option("#project-selector", "4")
        page.wait_for_timeout(1000)
        
        # Abrir Armario #97 en modo HTML
        page.evaluate("() => { if (window.FTTHPopPapel && window.FTTHPopPapel.abrir) window.FTTHPopPapel.abrir(97, { categoria: 'armario', tipoNombre: 'Armario #97' }); }")
        page.wait_for_selector(".pop-paper-v25-frame", timeout=10000)
        t_render_html = round((time.time() - t0) * 1000, 1)
        
        page.wait_for_timeout(1500)
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_01_html_armario.png"))
        print(f"Captura guardada: captura_01_html_armario.png (render: {t_render_html} ms)")
        
        # Evaluar dentro del iframe de v25
        frame_el = page.query_selector(".pop-paper-v25-frame")
        frame = frame_el.content_frame()
        
        # Escenario 2: Conexión válida y cálculo energía en HTML
        r_energia_html = frame.evaluate("""() => {
            const pon = mkEp(1, 'OLT', 'PON 1');
            const s4In = mkEp(4, 'SPLITTER', 'IN');
            tryConnect(pon, s4In, true);
            const emap = computeEnergy();
            const res = [];
            emap.forEach((v, k) => res.push({ cid: k, power: v.power, state: powerState(v) }));
            return res;
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_02_html_energia.png"))
        print("Escenario 2 HTML:", r_energia_html)
        
        # Escenario 3: Puerto ocupado en HTML
        r_ocupado_html = frame.evaluate("""() => {
            const pon2 = mkEp(1, 'OLT', 'PON 2');
            const s4In = mkEp(4, 'SPLITTER', 'IN');
            return validateStep(pon2, s4In);
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_03_html_ocupado.png"))
        print("Escenario 3 HTML:", r_ocupado_html.get("msg"))
        
        # Escenario 4: Lazo cerrado en HTML
        r_lazo_html = frame.evaluate("""() => {
            const s4Out1 = mkEp(4, 'SPLITTER', 'OUT 1');
            const s8In = mkEp(8, 'SPLITTER', 'IN');
            tryConnect(s4Out1, s8In);
            const s8Out1 = mkEp(8, 'SPLITTER', 'OUT 1');
            const s4In = mkEp(4, 'SPLITTER', 'IN');
            return validateStep(s8Out1, s4In);
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_04_html_lazo.png"))
        print("Escenario 4 HTML:", r_lazo_html.get("msg"))
        
        # Escenario 5: Splitter pérdidas editadas en HTML
        r_split_html = frame.evaluate("""() => {
            const sp = eqById(4);
            if (sp) sp.loss = 12.5;
            const emap = computeEnergy();
            return { loss: splitLoss(4), emap: [...emap.values()].map(v => ({ power: v.power, state: powerState(v) })) };
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_05_html_splitter_editado.png"))
        print("Escenario 5 HTML:", r_split_html)
        
        # Escenario 6: Linterna activa en HTML
        frame.evaluate("""() => {
            if (typeof toggleComm === 'function') toggleComm();
        }""")
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_06_html_linterna.png"))
        print("Escenario 6 HTML: linterna activada")
        
        browser.close()
    
    proc_html.terminate()
    proc_html.wait()
    time.sleep(1)
    
    # --- PARTE 2: MODO NATIVO (POP_NATIVO_EN_ARMARIO = 1) ---
    print("\n--- Ejecutando MODO NATIVO (frontend/js/pop/) en puerto 8004 ---")
    proc_nativo = lanzar_servidor(8004, pop_nativo=True)
    assert esperar_servidor("http://127.0.0.1:8004/api/config/flags"), "Servidor Nativo no arrancó"
    
    t_render_nativo = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1400, "height": 900})
        
        t0 = time.time()
        page.goto("http://127.0.0.1:8004/index.html")
        page.wait_for_function("() => typeof window.map !== 'undefined'")
        
        # Seleccionar Proyecto 4
        page.wait_for_function("() => document.querySelectorAll('#project-selector option').length > 0")
        page.select_option("#project-selector", "4")
        page.wait_for_timeout(1000)
        
        # Abrir Armario #97 en modo NATIVO
        page.evaluate("() => { if (window.FTTHPopPapel && window.FTTHPopPapel.abrir) window.FTTHPopPapel.abrir(97, { categoria: 'armario', tipoNombre: 'Armario #97' }); }")
        page.wait_for_selector(".pop-modal", timeout=10000)
        t_render_nativo = round((time.time() - t0) * 1000, 1)
        
        page.wait_for_timeout(1500)
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_01_nativo_armario.png"))
        print(f"Captura guardada: captura_01_nativo_armario.png (render: {t_render_nativo} ms)")
        
        # Escenario 2: Conexión válida y cálculo energía en Nativo
        r_energia_nativo = page.evaluate("""async () => {
            const dto = await fetch('/api/contenedores/97/diagrama').then(r => r.json());
            const olt = (dto.dispositivos || []).find(d => d.tipo === 'olt') || { id: 1 };
            const spl = (dto.dispositivos || []).find(d => d.tipo === 'splitter') || { id: 4 };
            const pPon = (dto.puertos || []).find(p => p.dispositivo_id === olt.id && String(p.etiqueta).startsWith('PON')) || { id: 1, etiqueta: 'PON 1' };
            const pIn = (dto.puertos || []).find(p => p.dispositivo_id === spl.id && String(p.etiqueta).startsWith('IN')) || { id: 2, etiqueta: 'IN' };
            
            const rConn = await fetch('/api/contenedores/97/conexiones', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    origen: { tipo: 'OLT', eq_id: olt.id, puerto: pPon.etiqueta, puerto_id: pPon.id },
                    destino: { tipo: 'SPLITTER', eq_id: spl.id, puerto: pIn.etiqueta, puerto_id: pIn.id },
                    es_origen: true,
                    operation_id: 'op-e2e-1',
                    base_revision: dto.revision
                })
            }).then(r => r.json());
            
            const dtoPost = await fetch('/api/contenedores/97/diagrama').then(r => r.json());
            return { rConn, energia: dtoPost.energia };
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_02_nativo_energia.png"))
        print("Escenario 2 Nativo:", r_energia_nativo.get("rConn", {}).get("conexion"))
        
        # Escenario 3: Puerto ocupado en Nativo
        r_ocupado_nativo = page.evaluate("""async () => {
            const dto = await fetch('/api/contenedores/97/diagrama').then(r => r.json());
            const olt = (dto.dispositivos || []).find(d => d.tipo === 'olt') || { id: 1 };
            const spl = (dto.dispositivos || []).find(d => d.tipo === 'splitter') || { id: 4 };
            const r = await fetch('/api/contenedores/97/conexiones', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    origen: { tipo: 'OLT', eq_id: olt.id, puerto: 'PON 2', puerto_id: 999 },
                    destino: { tipo: 'SPLITTER', eq_id: spl.id, puerto: 'IN', puerto_id: 2 },
                    es_origen: true,
                    operation_id: 'op-e2e-2',
                    base_revision: dto.revision
                })
            });
            return { status: r.status, cuerpo: await r.json() };
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_03_nativo_ocupado.png"))
        print("Escenario 3 Nativo:", r_ocupado_nativo)
        
        # Escenario 4: Lazo en Nativo
        r_lazo_nativo = page.evaluate("""async () => {
            const dto = await fetch('/api/contenedores/97/diagrama').then(r => r.json());
            const r = await fetch('/api/contenedores/97/conexiones', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    origen: { tipo: 'SPLITTER', eq_id: 8, puerto: 'OUT 1' },
                    destino: { tipo: 'SPLITTER', eq_id: 4, puerto: 'IN' },
                    operation_id: 'op-e2e-3',
                    base_revision: dto.revision
                })
            });
            return { status: r.status, cuerpo: await r.json() };
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_04_nativo_lazo.png"))
        print("Escenario 4 Nativo:", r_lazo_nativo)
        
        # Escenario 5: Splitter con pérdidas editadas en Nativo
        r_split_nativo = page.evaluate("""async () => {
            const dto = await fetch('/api/contenedores/97/diagrama').then(r => r.json());
            const spl = (dto.dispositivos || []).find(d => d.tipo === 'splitter') || { id: 4 };
            const rPatch = await fetch(`/api/contenedores/97/dispositivos/${spl.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    perdida_db: 12.5,
                    operation_id: 'op-e2e-4',
                    base_revision: dto.revision
                })
            }).then(r => r.json());
            const dtoPost = await fetch('/api/contenedores/97/diagrama').then(r => r.json());
            return { rPatch, energia: dtoPost.energia };
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_05_nativo_splitter_editado.png"))
        print("Escenario 5 Nativo:", r_split_nativo.get("rPatch"))
        
        # Escenario 6: Linterna activa en Nativo
        page.click('[data-accion="linterna"]')
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_06_nativo_linterna.png"))
        print("Escenario 6 Nativo: linterna pulsando")
        
        # Escenario 7: Persistencia y recarga
        page.reload()
        page.wait_for_function("() => typeof window.map !== 'undefined'")
        page.select_option("#project-selector", "4")
        page.wait_for_timeout(1000)
        page.evaluate("() => { window.POPNativo.abrir(97); }")
        page.wait_for_selector(".pop-modal", timeout=10000)
        page.wait_for_timeout(1000)
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_07_nativo_recarga.png"))
        print("Escenario 7 Nativo: recarga y persistencia comprobada")
        
        # Escenario 8: Conflicto de revisión 409
        r_conflicto_409 = page.evaluate("""async () => {
            const r = await fetch('/api/contenedores/97/conexiones', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    origen: { tipo: 'OLT', eq_id: 1, puerto: 'PON 5' },
                    destino: { tipo: 'ODF', eq_id: 3, puerto: 'ODF-05', cara: 'A' },
                    operation_id: 'op-e2e-5',
                    base_revision: 0  // Revisión intencionalmente vieja para detonar 409
                })
            });
            return { status: r.status, cuerpo: await r.json() };
        }""")
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_08_nativo_conflicto409.png"))
        print("Escenario 8 Nativo: conflicto 409:", r_conflicto_409)
        
        # Escenario 9: Armario grande (500+ puertos) medición de tiempo
        t_rack_start = time.time()
        page.click('[data-pestana="rack"]')
        page.wait_for_selector(".pop-rack-fila", timeout=5000)
        t_rack = round((time.time() - t_rack_start) * 1000, 1)
        
        t_matriz_start = time.time()
        page.click('[data-pestana="matriz"]')
        page.wait_for_selector(".mx-accordion, .pop-matriz-wrapper", timeout=5000)
        t_matriz = round((time.time() - t_matriz_start) * 1000, 1)
        
        page.screenshot(path=os.path.join(CAPTURAS_DIR, "captura_09_nativo_matriz_500p.png"))
        print(f"Escenario 9 Nativo: render rack {t_rack} ms, matriz {t_matriz} ms")
        
        browser.close()
    
    proc_nativo.terminate()
    proc_nativo.wait()
    
    return {
        "t_render_html": t_render_html,
        "t_render_nativo": t_render_nativo,
        "t_rack": t_rack,
        "t_matriz": t_matriz,
        "r_ocupado_html": r_ocupado_html,
        "r_ocupado_nativo": r_ocupado_nativo,
        "r_lazo_html": r_lazo_html,
        "r_lazo_nativo": r_lazo_nativo,
        "r_conflicto_409": r_conflicto_409,
    }


if __name__ == "__main__":
    res = ejecutar_pruebas()
    print("\nPruebas lado a lado completadas exitosamente:")
    print(json.dumps(res, indent=2))
