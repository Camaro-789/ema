"""
generar_vectores_cadenas_energia.py — Generador de vectores dorados de cadenas y energía (Fase B).

Abre `frontend/pop_gestor_v25.html` con Playwright (usando Edge del sistema) y ejecuta
SUS funciones canónicas (`validateStep`, `tryConnect`, `chainOf`, `computeEnergy`, `powerState`)
para registrar los resultados exactos que el servidor de Python debe emular.

Salida:
- backend/tests/vectores/vectores_cadenas.json
- backend/tests/vectores/vectores_energia.json
"""
import hashlib
import json
import os
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
PLANTILLA = os.path.join(BASE_DIR, "frontend", "pop_gestor_v25.html")
SALIDA_DIR = os.path.join(BASE_DIR, "backend", "tests", "vectores")
os.makedirs(SALIDA_DIR, exist_ok=True)


def sha256_archivo(ruta: str) -> str:
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest().lower()


def lanzar_navegador(playwright):
    for canal in ["msedge", "chrome", None]:
        try:
            if canal:
                return playwright.chromium.launch(channel=canal)
            return playwright.chromium.launch()
        except Exception:
            continue
    raise RuntimeError("No se pudo lanzar navegador para Playwright.")


def generar():
    html_abs = os.path.abspath(PLANTILLA).replace("\\", "/")
    print(f"Leyendo plantilla HTML: {html_abs}")
    hash_html = sha256_archivo(html_abs)

    with sync_playwright() as p:
        browser = lanzar_navegador(p)
        page = browser.new_page()
        page.goto(f"file:///{html_abs}", wait_until="domcontentloaded", timeout=60000)

        # -------------------------------------------------------------
        # 1. GENERACIÓN DE VECTORES DE CADENAS (P-009)
        # -------------------------------------------------------------
        script_cadenas = """() => {
            const casos = [];
            let n = 0;

            function addCaso(nombre, fn) {
                connections = [];
                connSeq = 0;
                for (const k in originTx) delete originTx[k];
                n++;
                const r = fn();
                casos.push({
                    id: `cad_${String(n).padStart(3, '0')}`,
                    nombre: nombre,
                    conexiones_previas: (r.previas || []).map(c => ({
                        id: c.id,
                        from: { tipo: c.from.type, eq_id: c.from.eqId, puerto: c.from.port, cara: c.from.face || null },
                        to: { tipo: c.to.type, eq_id: c.to.eqId, puerto: c.to.port, cara: c.to.face || null },
                        origin: !!c.origin,
                        signal: c.signal || null
                    })),
                    a: { tipo: r.a.type, eq_id: r.a.eqId, puerto: r.a.port, cara: r.a.face || null },
                    b: { tipo: r.b.type, eq_id: r.b.eqId, puerto: r.b.port, cara: r.b.face || null },
                    opciones: r.opciones || {},
                    splitters_info: r.splitters_info || {},
                    esperado: {
                        ok: !!r.res.ok,
                        mensaje: r.res.msg || '',
                    }
                });
            }

            // Caso 1: Lazo entre splitters (spl8 OUT 1 -> spl4 IN cuando spl4 OUT 1 ya va a spl8 IN)
            addCaso("Lazo cerrado entre splitters OUT e IN", () => {
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const s8_in = mkEp(8, 'SPLITTER', 'IN');
                const c1 = tryConnect(s4_out1, s8_in).conn;

                const s8_out1 = mkEp(8, 'SPLITTER', 'OUT 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const res = validateStep(s8_out1, s4_in);
                return { previas: [c1], a: s8_out1, b: s4_in, res, splitters_info: { 4: { puertos_out: 16 }, 8: { puertos_out: 8 } } };
            });

            // Caso 2: Intento de agregar segundo origen a cadena existente (asOrigin=true)
            addCaso("Segundo origen rechazado en cadena que ya tiene PON", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const c1 = tryConnect(pon1, s4_in, true).conn;

                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                const c2 = tryConnect(s4_out1, odf3A).conn;

                const cabH1 = mkEp(7, 'CABLE', 'HILO 1');
                const odf3B = mkEp(3, 'ODF', 'ODF-01', 'B');
                const res = validateStep(cabH1, odf3B, { asOrigin: true, signal: 'ACCESO' });
                return { previas: [c1, c2], a: cabH1, b: odf3B, opciones: { es_origen: true, senal: 'ACCESO' }, res };
            });

            // Caso 3: Conexión válida de cable hacia ODF en cadena existente sin asOrigin (asOrigin=false)
            addCaso("Conexión válida de cable hacia ODF en cadena existente sin asOrigin", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const c1 = tryConnect(pon1, s4_in, true).conn;

                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                const c2 = tryConnect(s4_out1, odf3A).conn;

                const cabH1 = mkEp(7, 'CABLE', 'HILO 1');
                const odf3B = mkEp(3, 'ODF', 'ODF-01', 'B');
                const res = validateStep(cabH1, odf3B, { asOrigin: false });
                return { previas: [c1, c2], a: cabH1, b: odf3B, opciones: { es_origen: false }, res };
            });

            // Caso 4: Unir dos cadenas que ya tienen cada una su propio origen (asOrigin=false)
            addCaso("Unir dos orígenes distintos rechazado", () => {
                const cabH1 = mkEp(7, 'CABLE', 'HILO 1');
                const odf3B = mkEp(3, 'ODF', 'ODF-01', 'B');
                const c1 = tryConnect(cabH1, odf3B, true, { signal: 'ACCESO' }).conn;

                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const c2 = tryConnect(pon1, s4_in, true).conn;

                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const res = validateStep(odf3A, s4_out1, { asOrigin: false });
                return { previas: [c1, c2], a: odf3A, b: s4_out1, opciones: { es_origen: false }, res };
            });

            // Caso 5: Switch SFP conectado directamente a Splitter OUT
            addCaso("Switch SFP conectado a Splitter OUT rechazado", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const cPon = tryConnect(pon1, s4_in, true).conn;
                const sfp1 = mkEp(2, 'SWITCH', 'SFP 1');
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const res = validateStep(sfp1, s4_out1);
                return { previas: [cPon], a: sfp1, b: s4_out1, res };
            });

            // Caso 6: PON conectado a Splitter AC rechazado
            addCaso("PON hacia Splitter AC rechazado", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const splAc = mkEp(11, 'SPLITTER', 'IN');
                const oldEqOf = window.eqOf;
                window.eqOf = (ep) => ep.eqId === 11 ? { id: 11, clase: 'AC' } : { id: ep.eqId, clase: 'AF' };
                const res = validateStep(pon1, splAc, { asOrigin: true });
                window.eqOf = oldEqOf;
                return { previas: [], a: pon1, b: splAc, opciones: { es_origen: true }, res };
            });

            // Caso 7: Splitter OUT hacia Splitter OUT rechazado
            addCaso("Splitter OUT a Splitter OUT rechazado", () => {
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const s8_out1 = mkEp(8, 'SPLITTER', 'OUT 1');
                const res = validateStep(s4_out1, s8_out1);
                return { previas: [], a: s4_out1, b: s8_out1, res };
            });

            // Caso 8: Splitter IN hacia Splitter IN rechazado
            addCaso("Splitter IN a Splitter IN rechazado", () => {
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const s8_in = mkEp(8, 'SPLITTER', 'IN');
                const res = validateStep(s4_in, s8_in);
                return { previas: [], a: s4_in, b: s8_in, res };
            });

            // Caso 9: RJ45 hacia SFP en el mismo switch rechazado (combinacion dev+dev mismo equipo)
            addCaso("RJ45 unido a SFP en mismo switch rechazado", () => {
                const rj = mkEp(2, 'SWITCH', 'RJ45 1');
                const sfp = mkEp(2, 'SWITCH', 'SFP 1');
                const res = validateStep(rj, sfp);
                return { previas: [], a: rj, b: sfp, res };
            });

            // Caso 10: RJ45 hacia RJ45 en distinto switch aceptado
            addCaso("RJ45 unido a RJ45 entre switches aceptado", () => {
                const rj1 = mkEp(2, 'SWITCH', 'RJ45 1');
                const rj2 = mkEp(5, 'SWITCH', 'RJ45 1');
                const res = validateStep(rj1, rj2);
                return { previas: [], a: rj1, b: rj2, res };
            });

            // Caso 11: Puerto ocupado rechazado
            addCaso("Puerto ya ocupado rechazado", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const c1 = tryConnect(pon1, s4_in, true).conn;
                const pon2 = mkEp(1, 'OLT', 'PON 2');
                const res = validateStep(pon2, s4_in);
                return { previas: [c1], a: pon2, b: s4_in, res };
            });

            // Caso 12: Conexión multi-salto válida PON -> Splitter IN -> OUT 1 -> ODF Cara A
            addCaso("Conexión en cadena multi-salto válida", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                const c1 = tryConnect(pon1, s4_in, true).conn;
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                const res = validateStep(s4_out1, odf3A);
                return { previas: [c1], a: s4_out1, b: odf3A, res };
            });

            return casos;
        }"""

        casos_cadenas = page.evaluate(script_cadenas)
        print(f"Generados {len(casos_cadenas)} vectores de cadenas.")

        # -------------------------------------------------------------
        # 2. GENERACIÓN DE VECTORES DE ENERGÍA (P-008)
        # -------------------------------------------------------------
        script_energia = """() => {
            const casos = [];
            let n = 0;

            function addCaso(nombre, fn) {
                connections = [];
                connSeq = 0;
                for (const k in originTx) delete originTx[k];
                const eq4 = eqById(4);
                if (eq4) { eq4.loss = null; eq4.ratio = 16; }
                n++;
                const r = fn();
                const emap = computeEnergy();
                const resMap = {};
                emap.forEach((v, k) => {
                    resMap[k] = {
                        conn_id: k,
                        power: Math.round(v.power * 100) / 100,
                        domain: v.domain,
                        copper: !!v.copper,
                        state: powerState(v)
                    };
                });
                casos.push({
                    id: `pwr_${String(n).padStart(3, '0')}`,
                    nombre: nombre,
                    conexiones: connections.map(c => ({
                        id: c.id,
                        from: { tipo: c.from.type, eq_id: c.from.eqId, puerto: c.from.port, cara: c.from.face || null },
                        to: { tipo: c.to.type, eq_id: c.to.eqId, puerto: c.to.port, cara: c.to.face || null },
                        origin: !!c.origin,
                        signal: c.signal || null,
                        tx_dbm: c.origin ? getTx(c.from) : null
                    })),
                    splitters_info: r.splitters_info || {},
                    perdidas_editadas: r.perdidas_editadas || {},
                    esperado: resMap
                });
            }

            // Caso 1: PON directo a ODF Cara A (TX = +3.0 dBm)
            addCaso("PON a ODF (3.0 - 0.3 = 2.7 dBm)", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                tryConnect(pon1, odf3A, true);
                return {};
            });

            // Caso 2: PON -> ODF A -> ODF B -> Cable 7 Hilo 1
            addCaso("PON a ODF a Cable (pass ODF -0.1)", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                tryConnect(pon1, odf3A, true);
                const odf3B = mkEp(3, 'ODF', 'ODF-01', 'B');
                const cabH1 = mkEp(7, 'CABLE', 'HILO 1');
                tryConnect(odf3B, cabH1);
                return {};
            });

            // Caso 3: PON -> Splitter 1:16 (eq4) -> OUT 1 -> ODF A
            addCaso("PON a Splitter 1x16 a ODF", () => {
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                tryConnect(pon1, s4_in, true);
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                tryConnect(s4_out1, odf3A);
                return { splitters_info: { 4: { division: '1x16', puertos_out: 16, perdida_db: 14.0 } } };
            });

            // Caso 4: Splitter divisiones 1:2, 1:4, 1:8, 1:32, 1:64
            const divisiones = [
                { div: '1x2', eqId: 20, loss: 3.7 },
                { div: '1x4', eqId: 21, loss: 7.3 },
                { div: '1x8', eqId: 22, loss: 10.7 },
                { div: '1x32', eqId: 23, loss: 17.5 },
                { div: '1x64', eqId: 24, loss: 21.0 }
            ];
            for (const d of divisiones) {
                addCaso(`PON a Splitter ${d.div}`, () => {
                    let eq = eqById(d.eqId);
                    if (!eq) {
                        eq = { id: d.eqId, tipo: 'SPLITTER', nombre: `Splitter ${d.div}`, ratio: parseInt(d.div.split('x')[1]), loss: null, clase: 'AF' };
                        equipmentData.push(eq);
                    }
                    const pon = mkEp(1, 'OLT', 'PON 1');
                    const splIn = mkEp(d.eqId, 'SPLITTER', 'IN');
                    tryConnect(pon, splIn, true);
                    return { splitters_info: { [d.eqId]: { division: d.div, perdida_db: d.loss, puertos_out: parseInt(d.div.split('x')[1]) } } };
                });
            }

            // Caso 5: Potencia baja (low) por cascada de splitters < -28 dBm
            addCaso("Cascada de splitters atenuacion baja < -28 dBm (state low)", () => {
                const eq4 = eqById(4);
                if (eq4) { eq4.ratio = 64; eq4.loss = 21.0; }
                let eq8 = eqById(8);
                if (!eq8) {
                    eq8 = { id: 8, tipo: 'SPLITTER', nombre: 'Splitter 1x16', ratio: 16, loss: 14.0, clase: 'AF' };
                    equipmentData.push(eq8);
                } else {
                    eq8.ratio = 16; eq8.loss = 14.0;
                }
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                tryConnect(pon1, s4_in, true);
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const s8_in = mkEp(8, 'SPLITTER', 'IN');
                tryConnect(s4_out1, s8_in);
                const s8_out1 = mkEp(8, 'SPLITTER', 'OUT 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                tryConnect(s8_out1, odf3A);
                return {
                    splitters_info: {
                        4: { division: '1x64', perdida_db: 21.0, puertos_out: 64 },
                        8: { division: '1x16', perdida_db: 14.0, puertos_out: 16 }
                    }
                };
            });

            // Caso 6: Enlace Switch SFP (-2.0 dBm) -> ODF A -> ODF B -> Switch 2 SFP
            addCaso("Enlace Switch SFP normal (state ok)", () => {
                const sfp1 = mkEp(2, 'SWITCH', 'SFP 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                tryConnect(sfp1, odf3A, true, { signal: 'ENLACE' });
                return {};
            });

            // Caso 7: Enlace Switch RJ45 (cobre, 0 dBm) -> Switch 2 RJ45
            addCaso("Enlace RJ45 cobre (state ok)", () => {
                const rj1 = mkEp(2, 'SWITCH', 'RJ45 1');
                const rj2 = mkEp(5, 'SWITCH', 'RJ45 1');
                tryConnect(rj1, rj2, true, { signal: 'ENLACE' });
                return {};
            });

            // Caso 8: Splitter con perdida personalizada editada (11.5 dB)
            addCaso("Splitter con perdida personalizada 11.5 dB", () => {
                const eq4 = eqById(4);
                if (eq4) eq4.loss = 11.5;
                const pon1 = mkEp(1, 'OLT', 'PON 1');
                const s4_in = mkEp(4, 'SPLITTER', 'IN');
                tryConnect(pon1, s4_in, true);
                const s4_out1 = mkEp(4, 'SPLITTER', 'OUT 1');
                const odf3A = mkEp(3, 'ODF', 'ODF-01', 'A');
                tryConnect(s4_out1, odf3A);
                return {
                    splitters_info: { 4: { division: '1x8', perdida_db: 11.5, puertos_out: 8 } },
                    perdidas_editadas: { 4: 11.5 }
                };
            });

            return casos;
        }"""

        casos_energia = page.evaluate(script_energia)
        print(f"Generados {len(casos_energia)} vectores de energía.")

        browser.close()

    # Guardar vectores
    doc_cadenas = {
        "fuente": "frontend/pop_gestor_v25.html",
        "sha256_plantilla": hash_html,
        "generado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "total": len(casos_cadenas),
        "casos": casos_cadenas,
    }
    ruta_cadenas = os.path.join(SALIDA_DIR, "vectores_cadenas.json")
    with open(ruta_cadenas, "w", encoding="utf-8") as f:
        json.dump(doc_cadenas, f, ensure_ascii=False, indent=2)
    print(f"Guardado: {ruta_cadenas}")

    doc_energia = {
        "fuente": "frontend/pop_gestor_v25.html",
        "sha256_plantilla": hash_html,
        "generado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "total": len(casos_energia),
        "casos": casos_energia,
    }
    ruta_energia = os.path.join(SALIDA_DIR, "vectores_energia.json")
    with open(ruta_energia, "w", encoding="utf-8") as f:
        json.dump(doc_energia, f, ensure_ascii=False, indent=2)
    print(f"Guardado: {ruta_energia}")


if __name__ == "__main__":
    generar()
