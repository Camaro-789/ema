"""
Pruebas unitarias de sostenibilidad y no-regresión (Estilo OZMap):
1. Trazabilidad bidireccional y cascada multi-ODF (Cable <-> ODF 1 <-> ODF 2 <-> OLT PON)
   en cualquier dirección de creación ("al revés" o de adentro hacia afuera).
2. Protección de geometría LineString al mover un cable de fibra (nunca se convierte en Point).
3. Guardia de contrato y ámbito de FTTHFibraInspector (Propiedades y Ruta de fibra).
"""
import pathlib
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.spatial import MapProject
import app.models.ftth_models as models
import app.models.ftth_logica as logica
from app.api.ftth_elementos import feature_from_elemento, actualizar_elemento
from app.domain.trazabilidad_optica import trazar_hilo, enriquecer_diagrama_con_trazabilidad


@pytest.fixture
def db_session():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()


def _crear_escenario_cascada_odf_al_reves(db):
    """
    Crea en BD en memoria:
    - Armario #1 con OLT (PON 1), ODF 1 (Puerto 1), ODF 2 (Puerto 1).
    - Caja NAP #2 con Splitter 1x8.
    - Cable conectando Armario #1 y Caja NAP #2.
    - Conexiones dentro del Armario creadas 'AL REVÉS' (desde el Cable hacia la PON):
        1) Cable (Hilo 1) -> ODF 1 (Puerto 1)
        2) ODF 1 (Puerto 1) -> ODF 2 (Puerto 1)   [puerto_origen = ODF 1, puerto_destino = ODF 2]
        3) ODF 2 (Puerto 1) -> OLT (PON 1)        [puerto_origen = ODF 2, puerto_destino = PON 1]
    """
    proy = MapProject(name="Proyecto Test OZMap Cascada")
    db.add(proy)
    db.flush()

    t_arm = models.FtthTipo(proyecto_id=proy.id, nombre_id="ARM-TEST", categoria="armario", propiedades={})
    t_nap = models.FtthTipo(proyecto_id=proy.id, nombre_id="NAP-TEST", categoria="cajanap", propiedades={})
    t_cab = models.FtthTipo(
        proyecto_id=proy.id,
        nombre_id="DROP-4H",
        categoria="cables",
        propiedades={"estructura": "drop", "fibras": 4, "looses": 1, "fibrasLoose": 4},
    )
    db.add_all([t_arm, t_nap, t_cab])
    db.flush()

    armario = logica.crear_elemento_en_db(
        db,
        proyecto_id=proy.id,
        tipo_id=t_arm.id,
        categoria="armario",
        lat=7.77275,
        lon=-72.23593,
        propiedades_instancia={"nombre": "POP CENTRAL"},
        commit=False,
    )
    caja = logica.crear_elemento_en_db(
        db,
        proyecto_id=proy.id,
        tipo_id=t_nap.id,
        categoria="cajanap",
        lat=7.77239,
        lon=-72.23864,
        propiedades_instancia={"nombre": "CAJA NIVEL 1"},
        commit=False,
    )
    cable = logica.crear_elemento_en_db(
        db,
        proyecto_id=proy.id,
        tipo_id=t_cab.id,
        categoria="cables",
        coords_json=[[-72.23864, 7.77239], [-72.23593, 7.77275]],
        propiedades_instancia={
            "nombre": "DROP 4H",
            "extremo_A_id": caja.id,
            "extremo_B_id": armario.id,
            "postes_intermedios": [armario.id],
        },
        commit=False,
    )
    db.flush()

    # Dispositivos en el Armario: OLT, ODF 1, ODF 2
    dev_olt = logica.FtthDispositivo(
        proyecto_id=proy.id, elemento_id=armario.id, tipo="olt", serie="OLT-HUAWEI", puertos_out=8
    )
    dev_odf1 = logica.FtthDispositivo(
        proyecto_id=proy.id, elemento_id=armario.id, tipo="odf", serie="ODF-1", puertos_out=12
    )
    dev_odf2 = logica.FtthDispositivo(
        proyecto_id=proy.id, elemento_id=armario.id, tipo="odf", serie="ODF-2", puertos_out=12
    )
    db.add_all([dev_olt, dev_odf1, dev_odf2])
    db.flush()

    p_pon1 = logica.FtthPuerto(
        proyecto_id=proy.id,
        elemento_id=armario.id,
        dispositivo_id=dev_olt.id,
        puerto_no=1,
        direccion="PON",
        etiqueta="PON 1",
        estado="ocupado",
    )
    p_odf1 = logica.FtthPuerto(
        proyecto_id=proy.id,
        elemento_id=armario.id,
        dispositivo_id=dev_odf1.id,
        puerto_no=1,
        direccion="PASO",
        etiqueta="P1",
        estado="ocupado",
    )
    p_odf2 = logica.FtthPuerto(
        proyecto_id=proy.id,
        elemento_id=armario.id,
        dispositivo_id=dev_odf2.id,
        puerto_no=1,
        direccion="PASO",
        etiqueta="P1",
        estado="ocupado",
    )
    db.add_all([p_pon1, p_odf1, p_odf2])
    db.flush()

    hilo1 = (
        db.query(logica.FtthCableFibra)
        .filter(logica.FtthCableFibra.elemento_id == cable.id, logica.FtthCableFibra.hilo_global_no == 1)
        .first()
    )
    assert hilo1 is not None

    # 1) Conector Cable Hilo 1 -> ODF 1 Puerto 1
    emp_cable_odf1 = logica.FtthEmpalme(
        proyecto_id=proy.id,
        nodo_id=armario.id,
        fibra_a_id=hilo1.id,
        puerto_id=p_odf1.id,
        tipo="conector",
        propiedades={"tipo_enlace": "conector", "fibra_id": hilo1.id, "puerto_id": p_odf1.id, "desde_fibra": True},
    )
    # 2) Jumper ODF 1 Puerto 1 -> ODF 2 Puerto 1 (creado de ODF 1 hacia ODF 2)
    emp_odf1_odf2 = logica.FtthEmpalme(
        proyecto_id=proy.id,
        nodo_id=armario.id,
        fibra_a_id=-p_odf1.id,
        puerto_id=p_odf2.id,
        tipo="jumper",
        propiedades={"tipo_enlace": "jumper", "puerto_origen_id": p_odf1.id, "puerto_destino_id": p_odf2.id},
    )
    # 3) Jumper ODF 2 Puerto 1 -> OLT PON 1 (creado AL REVÉS: de ODF 2 hacia PON 1)
    emp_odf2_pon1 = logica.FtthEmpalme(
        proyecto_id=proy.id,
        nodo_id=armario.id,
        fibra_a_id=-p_odf2.id,
        puerto_id=p_pon1.id,
        tipo="jumper",
        propiedades={"tipo_enlace": "jumper", "puerto_origen_id": p_odf2.id, "puerto_destino_id": p_pon1.id},
    )
    db.add_all([emp_cable_odf1, emp_odf1_odf2, emp_odf2_pon1])
    db.commit()

    return {
        "armario": armario,
        "caja": caja,
        "cable": cable,
        "hilo1": hilo1,
        "p_pon1": p_pon1,
        "p_odf1": p_odf1,
        "p_odf2": p_odf2,
        "dev_olt": dev_olt,
        "dev_odf1": dev_odf1,
        "dev_odf2": dev_odf2,
        "emp_cable_odf1": emp_cable_odf1,
        "emp_odf1_odf2": emp_odf1_odf2,
        "emp_odf2_pon1": emp_odf2_pon1,
    }


def test_trazabilidad_cascada_odf_a_odf_a_pon_al_reves(db_session):
    """
    Verifica que aunque el usuario conecte al revés:
        Cable (Hilo 1) -> ODF 1 -> ODF 2 -> OLT (PON 1)
    el motor de trazabilidad óptica rastrea bidireccionalmente los 2 ODFs en cascada,
    identifica a OLT PON 1 como origen (+3.00 dBm) y entrega luz en la Caja NAP.
    """
    esc = _crear_escenario_cascada_odf_al_reves(db_session)

    traza = trazar_hilo(db_session, esc["hilo1"].id, esc["caja"].id)
    assert traza is not None, "El hilo debe recibir luz a través de la cascada OLT <-> ODF 2 <-> ODF 1 <-> Cable"
    assert traza["estado_luz"] == "iluminado"
    assert traza["origen_tipo"] == "OLT"
    assert traza["origen_puerto_etiqueta"] == "PON 1"
    assert traza["tx_dbm"] == pytest.approx(3.00, abs=0.01)

    # Pérdida interna esperada en el POP con 2 ODFs:
    # 0.30 (jumper PON-ODF2) + 0.10 (paso ODF2) + 0.30 (jumper ODF2-ODF1) + 0.10 (paso ODF1) + 0.30 (conector ODF1-Cable) = 1.10 dB + pérdida cable (~0.12 dB)
    assert 1.15 <= traza["perdida_db"] <= 1.35
    assert traza["potencia_dbm"] == pytest.approx(3.00 - traza["perdida_db"], abs=0.01)

    # También debe propagar dentro del diagrama del propio Armario cuando los jumpers están invertidos
    hilos_dto = [{"id": esc["hilo1"].id, "fibra_id": esc["hilo1"].id}]
    dispositivos_dto = [
        {"id": esc["dev_olt"].id, "tipo": "olt", "serie": "OLT-HUAWEI"},
        {"id": esc["dev_odf1"].id, "tipo": "odf", "serie": "ODF-1"},
        {"id": esc["dev_odf2"].id, "tipo": "odf", "serie": "ODF-2"},
    ]
    puertos_dto = [
        {"id": esc["p_pon1"].id, "dispositivo_id": esc["dev_olt"].id, "puerto_no": 1, "direccion": "PON", "etiqueta": "PON 1"},
        {"id": esc["p_odf1"].id, "dispositivo_id": esc["dev_odf1"].id, "puerto_no": 1, "direccion": "PASO", "etiqueta": "P1"},
        {"id": esc["p_odf2"].id, "dispositivo_id": esc["dev_odf2"].id, "puerto_no": 1, "direccion": "PASO", "etiqueta": "P1"},
    ]
    empalmes_dto = [
        {
            "id": esc["emp_odf2_pon1"].id,
            "tipo": "jumper",
            "fibra_a_id": -esc["p_odf2"].id,
            "puerto_id": esc["p_pon1"].id,
            "propiedades": {"puerto_origen_id": esc["p_odf2"].id, "puerto_destino_id": esc["p_pon1"].id},
        },
        {
            "id": esc["emp_odf1_odf2"].id,
            "tipo": "jumper",
            "fibra_a_id": -esc["p_odf1"].id,
            "puerto_id": esc["p_odf2"].id,
            "propiedades": {"puerto_origen_id": esc["p_odf1"].id, "puerto_destino_id": esc["p_odf2"].id},
        },
        {
            "id": esc["emp_cable_odf1"].id,
            "tipo": "conector",
            "fibra_a_id": esc["hilo1"].id,
            "puerto_id": esc["p_odf1"].id,
            "propiedades": {"fibra_id": esc["hilo1"].id, "puerto_id": esc["p_odf1"].id},
        },
    ]

    enriquecer_diagrama_con_trazabilidad(
        esc["armario"].id, hilos_dto, dispositivos_dto, puertos_dto, empalmes_dto, db_session
    )
    assert puertos_dto[0]["potencia_dbm"] == pytest.approx(3.00, abs=0.01)
    assert puertos_dto[2]["estado_luz"] == "iluminado"  # ODF 2
    assert puertos_dto[1]["estado_luz"] == "iluminado"  # ODF 1
    assert hilos_dto[0]["estado_luz"] == "iluminado"    # Hilo 1 saliendo del ODF 1
    assert hilos_dto[0]["potencia_dbm"] == pytest.approx(1.90, abs=0.01)


def test_cable_nunca_desaparece_como_point_al_mover(db_session):
    """
    Verifica que si un cable tiene coords_json y se intenta mover enviando lat/lon
    (o si tenía lat/lon residuales en la BD), SIEMPRE conserva geometry.type == 'LineString'
    y mueve únicamente el vértice más cercano en vez de convertirse en un Point invisible.
    """
    esc = _crear_escenario_cascada_odf_al_reves(db_session)
    cable = esc["cable"]

    # Simular corrupción histórica: alguien grabó lat/lon en la fila del cable
    cable.lat = 7.77273
    cable.lon = -72.23594
    db_session.commit()

    feat = feature_from_elemento(cable)
    assert feat["geometry"]["type"] == "LineString", "Un cable con coords_json jamás debe serializarse como Point"
    assert len(feat["geometry"]["coordinates"]) == 2
    assert feat["properties"]["lat"] is None
    assert feat["properties"]["lon"] is None

    # Ahora mover un vértice del cable vía PUT /api/elementos/{id} con lat/lon
    res = actualizar_elemento(
        cable.id,
        {"lat": 7.77300, "lon": -72.23600, "origen_lat": 7.77275, "origen_lon": -72.23593},
        db_session,
    )
    assert res["status"] == "ok"
    db_session.refresh(cable)
    assert cable.lat is None
    assert cable.lon is None
    assert len(cable.coords_json) == 2
    assert cable.coords_json[0] == [-72.23864, 7.77239]  # primer vértice intacto
    assert cable.coords_json[1] == [-72.23600, 7.77300]  # segundo vértice movido


def test_contrato_inspector_fibra_sin_reference_error():
    """La geometria pura vive en frontend/src/lib/diagrama/fibraGeometria.ts; los JS legacy ya no existen."""
    raiz = pathlib.Path(__file__).resolve().parents[3]
    assert not (raiz / "frontend" / "js" / "diagrama" / "ftth-fibra-inspector.js").exists()
    assert not (raiz / "frontend" / "js" / "diagrama" / "ftth-fibra-geometria.js").exists()
    assert not (raiz / "frontend" / "js" / "diagrama" / "ftth-fusiones.js").exists()
    geom_ts = (raiz / "frontend" / "src" / "lib" / "diagrama" / "fibraGeometria.ts").read_text(encoding="utf-8")
    assert "export function resolverRecorridoFibra(" in geom_ts
    assert "objetosPorPosteRef" in geom_ts
    assert "export const FTTHFibraGeometria = Object.freeze" in geom_ts
    island = (raiz / "frontend" / "src" / "islands" / "FiberInspectorIsland.tsx").read_text(encoding="utf-8")
    assert "FTTHFibraGeometria" in island
    controller = (raiz / "frontend" / "src" / "lib" / "app" / "appController.ts").read_text(encoding="utf-8")
    adapters = (raiz / "frontend" / "src" / "lib" / "legacy" / "adapters.ts").read_text(encoding="utf-8")
    assert "openFiberInspector" in controller
    assert "FTTHFibraGeometria" in adapters and "FTTHFibraInspector" in adapters


def test_contrato_z_index_linterna_y_leyenda_sobre_armario():
    """
    Guardia del contrato ui-overlay-contract:
    Como .pop-modal-v25-native (Armario) tiene z-index: 500000, toda ventana flotante
    de trazabilidad o menú del POP montada en document.body (#torchWin, #commLegend,
    #hoverTrace, #lineMenu) DEBE tener z-index > 500000 para ser visible dentro del Armario,
    y #commLegend debe ocultarse cuando el Armario no está abierto (body:not(.pop-armario-open)).
    """
    import re
    raiz = pathlib.Path(__file__).resolve().parents[3]
    css_pop = (raiz / "frontend" / "public" / "css" / "pop-diagrama.css").read_text(encoding="utf-8")
    css_papel = (raiz / "frontend" / "public" / "css" / "pop-papel-dinamico.css").read_text(encoding="utf-8")

    for selector in ("#torchWin", "#commLegend", "#hoverTrace", "#lineMenu"):
        m = re.search(rf"{re.escape(selector)}[^{{]*\{{[^}}]*z-index:\s*(\d+)", css_pop)
        assert m is not None, f"Falta regla z-index para {selector} en pop-diagrama.css"
        z_val = int(m.group(1))
        assert z_val > 500000, (
            f"{selector} tiene z-index={z_val} <= 500000 (.pop-modal-v25-native): "
            "quedaría oculto detrás del Armario"
        )

    # El DOM legacy #torchWin.torch-win-floating de luzGlobal.ts ya no existe:
    # la ventana de trazabilidad es TraceInspectorIsland (Z_CLASS.trace = 560000).
    assert "#torchWin.torch-win-floating" not in css_papel
    assert "body:not(.pop-armario-open) #commLegend" in css_pop, (
        "#commLegend debe ocultarse automáticamente fuera del Armario para no quedar sobre el mapa"
    )


def test_contrato_migracion_isla_trace_inspector():
    """
    Guardia de migración Strangler Fig:
    Verifica que la ventana de trazabilidad y linterna óptica se migró a la isla
    React 19 + shadcn/ui (TraceInspectorIsland) desacoplando el DOM manual.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    island_file = raiz / "frontend" / "src" / "islands" / "TraceInspectorIsland.tsx"
    assert island_file.exists(), "Falta frontend/src/islands/TraceInspectorIsland.tsx"

    island_content = island_file.read_text(encoding="utf-8")
    assert "export const TraceInspectorIsland" in island_content
    assert "parseStepItem" in island_content
    assert "Z_CLASS.trace" in island_content or "z-[560000]" in island_content

    shell_content = (raiz / "frontend" / "src" / "app" / "AppShell.tsx").read_text(encoding="utf-8")
    controller_content = (raiz / "frontend" / "src" / "lib" / "app" / "appController.ts").read_text(encoding="utf-8")
    assert "TraceInspectorIsland" in shell_content
    assert "<TraceInspectorIsland" in shell_content
    assert "openTrace" in controller_content
    assert "setCommData" in controller_content

    assert not (raiz / "frontend" / "js" / "trazabilidad" / "ftth-luz-global.js").exists()
    luz_global_file = raiz / "frontend" / "src" / "lib" / "trazabilidad" / "luzGlobal.ts"
    luz_content = luz_global_file.read_text(encoding="utf-8")
    assert "islands.openTrace" in luz_content

    torch_trace_file = raiz / "frontend" / "src" / "lib" / "pop" / "engine" / "torchTrace.ts"
    pulse_comm_file = raiz / "frontend" / "src" / "lib" / "pop" / "engine" / "pulseComm.ts"
    torch_trace_content = torch_trace_file.read_text(encoding="utf-8")
    pulse_comm_content = pulse_comm_file.read_text(encoding="utf-8")
    assert "islands.openTrace" in torch_trace_content
    assert "islands.setCommData" in pulse_comm_content


def test_contrato_migracion_isla_pop_dialogs():
    """
    Guardia de migración Strangler Fig:
    Verifica que los modales del Armario (Slot Config, Signal Config, Line Menu)
    se migraron a PopDialogsIsland desacoplando los divs y modales manuales.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    island_file = raiz / "frontend" / "src" / "islands" / "PopDialogsIsland.tsx"
    assert island_file.exists(), "Falta frontend/src/islands/PopDialogsIsland.tsx"

    island_content = island_file.read_text(encoding="utf-8")
    assert "export const PopDialogsIsland" in island_content
    assert "SlotConfigPayload" in island_content
    assert "SignalConfigPayload" in island_content
    assert "LineActionMenuPayload" in island_content

    shell_content = (raiz / "frontend" / "src" / "app" / "AppShell.tsx").read_text(encoding="utf-8")
    controller_content = (raiz / "frontend" / "src" / "lib" / "app" / "appController.ts").read_text(encoding="utf-8")
    assert "PopDialogsIsland" in shell_content
    assert "<PopDialogsIsland" in shell_content
    assert "openSlotConfig" in controller_content
    assert "openSignalConfig" in controller_content
    assert "openLineMenu" in controller_content

    assert not (raiz / "frontend" / "js" / "pop" / "v25-nativo-engine.js").exists()
    init_engine_file = raiz / "frontend" / "src" / "lib" / "pop" / "engine" / "initEngine.ts"
    trace_session_file = raiz / "frontend" / "src" / "lib" / "pop" / "engine" / "traceSession.ts"
    pulse_comm_file = raiz / "frontend" / "src" / "lib" / "pop" / "engine" / "pulseComm.ts"
    init_engine_content = init_engine_file.read_text(encoding="utf-8")
    trace_session_content = trace_session_file.read_text(encoding="utf-8")
    pulse_comm_content = pulse_comm_file.read_text(encoding="utf-8")
    assert "islands.openSlotConfig" in pulse_comm_content
    assert "islands.openSignalConfig" in trace_session_content
    assert "islands.openLineMenu" in init_engine_content


def test_contrato_migracion_isla_fiber_inspector():
    """
    Guardia de migración Strangler Fig:
    Verifica que el Inspector de Fibra y Cables se migró a FiberInspectorIsland
    desacoplando el DOM manual de ffi-aside y preservando resolverRecorridoFibra.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    island_file = raiz / "frontend" / "src" / "islands" / "FiberInspectorIsland.tsx"
    assert island_file.exists(), "Falta frontend/src/islands/FiberInspectorIsland.tsx"

    island_content = island_file.read_text(encoding="utf-8")
    assert "export const FiberInspectorIsland" in island_content
    assert "TimelineNode" in island_content
    assert "RouteSummaryData" in island_content
    assert "Z_CLASS.modal" in island_content or "z-[550000]" in island_content
    # La isla usa el módulo puro compartido y no el archivo legacy del inspector.
    assert "FTTHFibraGeometria" in island_content
    assert "FTTHFibraInspector" not in island_content
    geom_path = raiz / "frontend" / "src" / "lib" / "diagrama" / "fibraGeometria.ts"
    assert geom_path.exists()
    assert not (raiz / "frontend" / "js" / "diagrama" / "ftth-fibra-geometria.js").exists()
    assert "resolverRecorridoFibra" in geom_path.read_text(encoding="utf-8")

    shell_content = (raiz / "frontend" / "src" / "app" / "AppShell.tsx").read_text(encoding="utf-8")
    controller_content = (raiz / "frontend" / "src" / "lib" / "app" / "appController.ts").read_text(encoding="utf-8")
    adapters_content = (raiz / "frontend" / "src" / "lib" / "legacy" / "adapters.ts").read_text(encoding="utf-8")
    assert "FiberInspectorIsland" in shell_content
    assert "<FiberInspectorIsland" in shell_content
    assert "openFiberInspector" in controller_content

    assert not (raiz / "frontend" / "js" / "diagrama" / "ftth-fibra-inspector.js").exists()
    assert "FTTHFibraGeometria" in adapters_content


def test_contrato_migracion_isla_splitter_inspector():
    """
    Guardia de migración Strangler Fig:
    Verifica que el Inspector de Splitter se migró a SplitterInspectorIsland
    desacoplando el DOM manual de fsi-aside y delegando limpiamente desde ftth-splitter-inspector.js.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    island_file = raiz / "frontend" / "src" / "islands" / "SplitterInspectorIsland.tsx"
    assert island_file.exists(), "Falta frontend/src/islands/SplitterInspectorIsland.tsx"

    island_content = island_file.read_text(encoding="utf-8")
    assert "export const SplitterInspectorIsland" in island_content
    assert "SplitterInspectorIslandProps" in island_content
    assert "Z_CLASS.modal" in island_content or "z-[550000]" in island_content
    assert "Z_CLASS.submodal" in island_content or "z-[565000]" in island_content
    assert "rounded-none" in island_content

    shell_content = (raiz / "frontend" / "src" / "app" / "AppShell.tsx").read_text(encoding="utf-8")
    controller_content = (raiz / "frontend" / "src" / "lib" / "app" / "appController.ts").read_text(encoding="utf-8")
    assert "SplitterInspectorIsland" in shell_content
    assert "<SplitterInspectorIsland" in shell_content
    assert "openSplitterInspector" in controller_content

    assert not (raiz / "frontend" / "js" / "diagrama" / "ftth-splitter-inspector.js").exists()


def test_contrato_migracion_isla_armario_props():
    """
    Guardia de migración Strangler Fig:
    Verifica que el Inspector de Armario/POP se migró a ArmarioPropsIsland
    desacoplando el DOM manual de popPropArmarioOverlay y delegando limpiamente desde ftth-armario-props.js.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    island_file = raiz / "frontend" / "src" / "islands" / "ArmarioPropsIsland.tsx"
    assert island_file.exists(), "Falta frontend/src/islands/ArmarioPropsIsland.tsx"

    island_content = island_file.read_text(encoding="utf-8")
    assert "export const ArmarioPropsIsland" in island_content
    assert "ArmarioPropsIslandProps" in island_content
    assert "rounded-none" in island_content

    shell_content = (raiz / "frontend" / "src" / "app" / "AppShell.tsx").read_text(encoding="utf-8")
    controller_content = (raiz / "frontend" / "src" / "lib" / "app" / "appController.ts").read_text(encoding="utf-8")
    assert "ArmarioPropsIsland" in shell_content
    assert "<ArmarioPropsIsland" in shell_content
    assert "openArmarioProps" in controller_content

    props_js_file = raiz / "frontend" / "js" / "pop" / "ftth-armario-props.js"
    assert not props_js_file.exists(), "El JS legacy del armario debe estar retirado"

    index_file = raiz / "frontend" / "index.html"
    index_content = index_file.read_text(encoding="utf-8")
    assert "ftth-armario-props.js" not in index_content
    assert "armario-props.css" not in index_content


def test_contrato_migracion_isla_cable_extremos_y_picker():
    """
    Guardia de migración Strangler Fig:
    Verifica que los modales de extremos de cable, prompt de reserva y picker de tipos
    se migraron a islas shadcn desacoplando el DOM manual de ftth-mapa.js.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    extremos_file = raiz / "frontend" / "src" / "islands" / "CableExtremosModalIsland.tsx"
    picker_file = raiz / "frontend" / "src" / "islands" / "TypePickerIsland.tsx"
    assert extremos_file.exists(), "Falta frontend/src/islands/CableExtremosModalIsland.tsx"
    assert picker_file.exists(), "Falta frontend/src/islands/TypePickerIsland.tsx"

    assert "rounded-none" in extremos_file.read_text(encoding="utf-8")
    assert "rounded-none" in picker_file.read_text(encoding="utf-8")

    shell_content = (raiz / "frontend" / "src" / "app" / "AppShell.tsx").read_text(encoding="utf-8")
    controller_content = (raiz / "frontend" / "src" / "lib" / "app" / "appController.ts").read_text(encoding="utf-8")
    assert "CableExtremosModalIsland" in shell_content
    assert "TypePickerIsland" in shell_content
    assert "openCableExtremos" in controller_content
    assert "openReservaPrompt" in controller_content
    assert "openTypePicker" in controller_content

    mapa_file = raiz / "frontend" / "src" / "lib" / "map" / "mapa.ts"
    assert not (raiz / "frontend" / "js" / "mapa" / "ftth-mapa.js").exists()
    mapa_content = mapa_file.read_text(encoding="utf-8")
    assert "openCableExtremos" in mapa_content
    assert "openReservaPrompt" in mapa_content
    assert "openTypePicker" in mapa_content


def test_contrato_panel_capas_unico():
    """
    Guardia de depuración: debe existir UN solo panel de capas.

    El árbol legacy (#folders-panel) conserva drag & drop y asignación de
    carpetas; la isla React duplicada se retiró porque había perdido esa
    funcionalidad y compartía capas de cajas/mangas.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    proj_file = raiz / "frontend" / "src" / "islands" / "ProjectManagerIsland.tsx"
    layers_file = raiz / "frontend" / "src" / "islands" / "LayersTreeIsland.tsx"
    assert proj_file.exists(), "Falta frontend/src/islands/ProjectManagerIsland.tsx"
    assert not layers_file.exists(), "LayersTreeIsland duplicado no debe volver"

    assert "rounded-none" in proj_file.read_text(encoding="utf-8")

    index_file = raiz / "frontend" / "index.html"
    index_content = index_file.read_text(encoding="utf-8")
    assert "project-manager-mount" in index_content
    assert 'id="folders-panel"' in index_content
    rail = (raiz / "frontend" / "src" / "islands" / "LeftRailIsland.tsx").read_text(encoding="utf-8")
    assert "Carpetas y Capas" in rail
    assert not (raiz / "frontend" / "js" / "ftth-carpetas.js").exists()
    bridge = (raiz / "frontend" / "src" / "lib" / "layers" / "layersBridge.ts").read_text(encoding="utf-8")
    adapters = (raiz / "frontend" / "src" / "lib" / "legacy" / "adapters.ts").read_text(encoding="utf-8")
    shell_content = (raiz / "frontend" / "src" / "app" / "AppShell.tsx").read_text(encoding="utf-8")
    assert "FTTHCarpetas" in adapters and "layersBridge" in bridge
    assert "ProjectManagerIsland" in shell_content
    assert "LayersTreeIsland" not in shell_content
    assert "openLayersTree" not in shell_content


def test_guardia_cartografia_postes_coincide_con_cables():
    """
    Guardia de precisión cartográfica y topológica FTTH (Nivel OZMap):
    Verifica que la capa ftth-postes-layer esté anclada estrictamente al centro
    ('icon-anchor': 'center' y 'icon-offset': [0, 0]) para que los postes
    coincidan al 100% con los vértices de los cables de fibra en MapLibre GL JS,
    evitando desplazamientos visuales al norte por anclaje inferior de pines.
    """
    raiz = pathlib.Path(__file__).resolve().parents[3]
    mapa_file = raiz / "frontend" / "src" / "lib" / "map" / "mapa.ts"
    mapa_content = mapa_file.read_text(encoding="utf-8")
    capas_file = raiz / "frontend" / "src" / "lib" / "map" / "capas.ts"
    capas_content = capas_file.read_text(encoding="utf-8")

    assert "'icon-image': 'ftth-shape-square'" in capas_content
    assert "'icon-offset': [0, 0]" in capas_content
    assert "'icon-anchor': 'center'" in capas_content
    assert "FTTHCapasMapa.asegurarCapasEtiquetas" in mapa_content


def test_calculo_splitters_balanceados_y_desbalanceados_fbt():
    """
    Verifica que el motor óptico calcule con precisión industrial (OZMap):
    1. Splitters balanceados PLC (1x2 a 1x64).
    2. Splitters desbalanceados FBT (10/90, 5/95, 20/80) diferenciando
       entre puerto tap (derivación) y puerto thru (paso).
    """
    from app.domain.trazabilidad_optica import perdida_splitter as perdida_optica
    from app.domain.reglas import perdida_splitter as perdida_reglas

    # Balanceados
    assert perdida_optica("1x2") == 3.70
    assert perdida_optica("1x8") == 10.70
    assert perdida_optica("1x64") == 21.00
    assert perdida_reglas("1x8") == 10.70

    # Desbalanceados FBT 10/90 (Puerto 1 = Tap 10%, Puerto 2 = Thru 90%)
    assert perdida_optica("10/90", puerto_no=1) == 10.60
    assert perdida_optica("10/90", puerto_no=2) == 0.80
    assert perdida_reglas("10/90", puerto_no=1) == 10.60
    assert perdida_reglas("10/90", puerto_no=2) == 0.80

    # Desbalanceados FBT 5/95 (Puerto 1 = Tap 5%, Puerto 2 = Thru 95%)
    assert perdida_optica("5/95", puerto_no=1) == 14.60
    assert perdida_optica("5/95", puerto_no=2) == 0.60


def test_localizador_evento_otdr_dominio_y_frontend_contrato():
    """
    Guardia de funcionalidad OTDR / Localizador de Fallas (Estándar OZMap):
    1. Verifica que la función pura calcular_evento_otdr en el dominio calcule
       la posición geográfica interpolada [lon, lat], distancia y atenuación.
    2. Verifica que ftth-mapa.js exporte localizarEventoOTDR y tenga el menú contextual.
    3. Verifica que los botones de OTDR (v7-otdr-left / v7-otdr-right) en el diagrama
       de cajas (ftth-pop-papel.js) estén enlazados a FTTHMapa.localizarEventoOTDR.
    """
    from app.domain.topologia_cables import calcular_evento_otdr

    coords_cable = [
        [-72.23820, 7.77170],
        [-72.23850, 7.77200],
        [-72.23900, 7.77250],
    ]

    # Medición adelante (A -> B)
    res_adelante = calcular_evento_otdr(coords_cable, distancia_m=45.0, direccion="adelante")
    assert not res_adelante.get("error")
    assert res_adelante["distancia_m"] == 45.0
    assert res_adelante["longitud_total_m"] > 100.0
    assert len(res_adelante["coordenadas"]) == 2
    assert res_adelante["atenuacion_estimada_db"] > 0.0

    # Medición atrás (B -> A)
    res_atras = calcular_evento_otdr(coords_cable, distancia_m=45.0, direccion="atras")
    assert not res_atras.get("error")
    assert res_atras["coordenadas"] != res_adelante["coordenadas"]

    # Contrato Frontend ftth-mapa.js
    import re
    raiz = pathlib.Path(__file__).resolve().parents[3]
    mapa_js = (raiz / "frontend" / "src" / "lib" / "map" / "mapa.ts").read_text(encoding="utf-8")
    otdr_js = (raiz / "frontend" / "src" / "lib" / "map" / "otdr.ts").read_text(encoding="utf-8")
    assert "localizarEventoOTDR" in mapa_js
    assert "calcularEventoOTDR" in mapa_js
    assert "limpiarEventoOTDR" in mapa_js
    assert "obtenerCablesDeNodo" in mapa_js
    assert "abrirHerramientaOTDRGlobal" in mapa_js
    assert "ejecutarAccionContextMenu" in mapa_js
    assert "openOtdrModal" in mapa_js or "openOtdrModal" in otdr_js
    assert "FTTHOtdrMapa.crear({" in mapa_js
    menu_island = (
        raiz / "frontend" / "src" / "islands" / "MapContextMenuIsland.tsx"
    ).read_text(encoding="utf-8")
    assert "cable-otdr" in menu_island

    # Contrato Frontend popPapel TS (enlace de botones OTDR del diagrama)
    assert not (raiz / "frontend" / "js" / "ftth-pop-papel.js").exists()
    dom_helpers_ts = (raiz / "frontend" / "src" / "lib" / "popPapel" / "domHelpers.ts").read_text(encoding="utf-8")
    panel_derecho_ts = (raiz / "frontend" / "src" / "lib" / "popPapel" / "panelDerecho.ts").read_text(encoding="utf-8")
    otdr_caja_island_ts = (raiz / "frontend" / "src" / "islands" / "OtdrCajaModalIsland.tsx").read_text(encoding="utf-8")
    assert "'v7-otdr-left'" in dom_helpers_ts
    assert "'v7-otdr-right'" in dom_helpers_ts
    assert "v7-otdr-btn-localizar" in otdr_caja_island_ts
    assert "FTTHMapa.localizarEventoOTDR" in panel_derecho_ts

    # Contrato Integrado de OTDR en Diagramas (sin botón flotante en mapa exterior)
    index_html = (raiz / "frontend" / "index.html").read_text(encoding="utf-8")
    diagrama_isla = (raiz / "frontend" / "src" / "islands" / "DiagramaModalIsland.tsx").read_text(encoding="utf-8")
    assert "btn-otdr-topbar" not in index_html
    assert "id=\"ftth-diagrama-modal\"" not in index_html
    assert 'id="otdrLeft"' in diagrama_isla
    assert 'id="otdrRight"' in diagrama_isla

    # Contrato OTDR en Papel Dinámico y Armario
    assert not (raiz / "frontend" / "js" / "pop" / "v25-nativo.js").exists()
    v25_body_ts = (raiz / "frontend" / "src" / "lib" / "pop" / "v25BodyTree.ts").read_text(encoding="utf-8")
    assert '"id":"popOtdrL"' in v25_body_ts
    assert '"id":"popOtdrR"' in v25_body_ts

    assert not (raiz / "frontend" / "js" / "pop" / "v25-nativo-engine.js").exists()
    init_engine_ts = (raiz / "frontend" / "src" / "lib" / "pop" / "engine" / "initEngine.ts").read_text(encoding="utf-8")
    engine_otdr_ts = (raiz / "frontend" / "src" / "lib" / "pop" / "engineOtdr.ts").read_text(encoding="utf-8")
    assert "triggerOtdrArmario" in init_engine_ts
    assert "export function triggerOtdrArmario" in engine_otdr_ts

    # Los OTDR del armario (POP) y del diagrama lógico ya no los crea el motor con
    # DOM directo: son islas React (ModalShell con Z_LAYER.modal = 550000), por
    # encima del modal nativo v25 (500000). Caja/Manga usa el mismo ModalShell
    # vía dialogs.content. Ya no hacen falta overrides CSS por id.
    assert "openPopOtdr" in engine_otdr_ts
    assert "oz-pop-otdr-dialog" not in engine_otdr_ts
    for island_rel in (
        "frontend/src/islands/PopOtdrModalIsland.tsx",
        "frontend/src/islands/DiagramaOtdrModalIsland.tsx",
    ):
        island_otdr = (raiz / island_rel).read_text(encoding="utf-8")
        assert "<ModalShell" in island_otdr, f"{island_rel} debe usar ModalShell"
    zlayers_ts = (raiz / "frontend" / "src" / "lib" / "ui" / "zLayers.ts").read_text(encoding="utf-8")
    assert re.search(r"modal:\s*550000", zlayers_ts)
    for css_rel in ("frontend/public/css/pop-diagrama.css", "frontend/public/css/pop-papel-dinamico.css"):
        css_txt = (raiz / css_rel).read_text(encoding="utf-8")
        for viejo in ("#oz-pop-otdr-dialog", "#oz-diag-otdr-dialog", "#oz-v7-info-dialog"):
            assert viejo not in css_txt, f"{css_rel} conserva el override obsoleto {viejo}"

    diag_ts = (raiz / "frontend" / "src" / "lib" / "diagrama" / "diagrama.ts").read_text(encoding="utf-8")
    assert not (raiz / "frontend" / "js" / "diagrama" / "ftth-diagrama.js").exists()
    assert "triggerOtdrDiagrama" in diag_ts


def _crear_cable_para_calculo(db, coords_json, props_tipo=None, props_instancia=None, reserva_a=0.0, reserva_b=0.0):
    proy = MapProject(name="Proyecto Test Calculos Opticos")
    db.add(proy)
    db.flush()

    tipo_props = {"estructura": "drop", "fibras": 2, "looses": 1, "fibrasLoose": 2}
    if props_tipo:
        tipo_props.update(props_tipo)

    t_cab = models.FtthTipo(
        proyecto_id=proy.id,
        nombre_id="DROP-CALC-TEST",
        categoria="cables",
        propiedades=tipo_props,
    )
    db.add(t_cab)
    db.flush()

    cable = logica.crear_elemento_en_db(
        db,
        proyecto_id=proy.id,
        tipo_id=t_cab.id,
        categoria="cables",
        coords_json=coords_json,
        propiedades_instancia=props_instancia or {"nombre": "CABLE CALC"},
        commit=False,
    )
    cable.reserva_A_m = reserva_a
    cable.reserva_B_m = reserva_b
    db.flush()

    hilo = (
        db.query(logica.FtthCableFibra)
        .filter(logica.FtthCableFibra.elemento_id == cable.id, logica.FtthCableFibra.hilo_global_no == 1)
        .first()
    )
    assert hilo is not None
    return cable, hilo


def test_perdida_cable_real_usa_orden_lon_lat_tachira(db_session):
    from app.domain.trazabilidad_optica_mod.calculos import _calcular_perdida_cable_real
    from app.api.reportes_mod.metricas import _longitud_cable_m

    # Coordenadas reales en Táchira (lon ≈ -72, lat ≈ 7): tramo N-S de ~1.112 km
    coords_tachira = [[-72.23500, 7.77200], [-72.23500, 7.78200]]
    _, hilo = _crear_cable_para_calculo(
        db_session,
        coords_json=coords_tachira,
        props_tipo={"atenuacion": 1.0},
    )

    distancia_ref_m = _longitud_cable_m(coords_tachira)
    esperado_db = round(max(0.01, (distancia_ref_m / 1000.0) * 1.0), 2)
    perdida = _calcular_perdida_cable_real(hilo.id, db_session)

    assert 1100.0 <= distancia_ref_m <= 1125.0
    assert perdida == esperado_db


def test_perdida_cable_real_prioriza_instancia_y_respeta_cero(db_session):
    from app.domain.trazabilidad_optica_mod.calculos import _calcular_perdida_cable_real

    coords = [[-72.23500, 7.77200], [-72.23500, 7.78200]]  # ~1.112 km

    # Instancia con atenuacion=0.0 debe imponerse a plantilla con 0.40
    _, hilo_inst = _crear_cable_para_calculo(
        db_session,
        coords_json=coords,
        props_tipo={"atenuacion": 0.40},
        props_instancia={"nombre": "CABLE CERO INST", "atenuacion": 0.0},
    )
    assert _calcular_perdida_cable_real(hilo_inst.id, db_session) == 0.01

    # Plantilla con atenuacion=0.0 no debe tratarse como falsy (no caer a fallback 0.40)
    _, hilo_tipo = _crear_cable_para_calculo(
        db_session,
        coords_json=coords,
        props_tipo={"atenuacion": 0.0},
        props_instancia={"nombre": "CABLE CERO TIPO"},
    )
    assert _calcular_perdida_cable_real(hilo_tipo.id, db_session) == 0.01


def test_perdida_splitter_usa_etiqueta_puerto_thru_tap(db_session):
    from app.domain.trazabilidad_optica_mod.calculos import perdida_splitter

    # Si el puerto 1 lleva etiqueta/rol THRU debe usar thru_loss y no asumir puerto 2
    assert perdida_splitter("10/90", puerto_no=1, puerto_etiqueta="THRU") == 0.80
    assert perdida_splitter("10/90", puerto_no=2, puerto_etiqueta="TAP") == 10.60
    assert perdida_splitter("5/95", puerto_no=1, puerto_etiqueta="PASO 95%") == 0.60

    # El enriquecimiento de diagrama debe respetar THRU en puerto 1 y TAP en puerto 2
    dispositivos = [
        {"id": 10, "tipo": "splitter", "division": "10/90", "potencia_manual_dbm": 0.0, "serie": "FBT-1"}
    ]
    puertos = [
        {"id": 100, "dispositivo_id": 10, "direccion": "IN", "puerto_no": 1},
        {"id": 101, "dispositivo_id": 10, "direccion": "OUT", "puerto_no": 1, "etiqueta": "THRU"},
        {"id": 102, "dispositivo_id": 10, "direccion": "OUT", "puerto_no": 2, "etiqueta": "TAP"},
    ]
    enriquecer_diagrama_con_trazabilidad(1, [], dispositivos, puertos, [], db_session)

    assert puertos[1]["potencia_dbm"] == -0.80
    assert puertos[2]["potencia_dbm"] == -10.60


def test_calcular_perdida_cable_real_loguea_geometria_invalida(db_session, caplog, monkeypatch):
    import logging
    from app.domain.trazabilidad_optica_mod import calculos as calculos_mod
    from app.domain.trazabilidad_optica_mod.calculos import (
        _calcular_perdida_cable_real,
        PERDIDA_FIBRA_NOMINAL,
    )

    # Alembic (al importar app.main en otros tests) puede dejar disabled=True en loggers previos
    monkeypatch.setattr(calculos_mod.logger, "disabled", False)

    cable, hilo = _crear_cable_para_calculo(
        db_session,
        coords_json=[[-72.23500, 7.77200], [-72.23500, 7.78200]],
        props_tipo={"atenuacion": 0.40},
    )
    cable.coords_json = [["invalido", "invalido"], [0.0, 0.0]]
    db_session.flush()

    with caplog.at_level(logging.WARNING, logger="app.domain.trazabilidad_optica_mod.calculos"):
        perdida = _calcular_perdida_cable_real(hilo.id, db_session)

    assert perdida == PERDIDA_FIBRA_NOMINAL
    assert any(
        r.levelno >= logging.WARNING and str(hilo.id) in r.getMessage()
        for r in caplog.records
    )


def test_formato_splitter_label_sin_prefijo_duplicado():
    from types import SimpleNamespace
    from app.domain.trazabilidad_optica_mod.calculos import formato_splitter_label

    d_guion = SimpleNamespace(id=1, tipo_id=None, division="1x8", serie="splitter-123", propiedades={})
    lbl_guion = formato_splitter_label(d_guion)
    assert lbl_guion == "splitter-123 · 1x8 · AF"
    assert "Splitter: splitter" not in lbl_guion

    d_dos_puntos = SimpleNamespace(id=2, tipo_id=None, division="1x8", serie="Splitter: ABC", propiedades={})
    lbl_dos_puntos = formato_splitter_label(d_dos_puntos)
    assert lbl_dos_puntos == "Splitter: ABC · 1x8 · AF"

    d_sin_serie = SimpleNamespace(id=7, tipo_id=None, division="1x8", serie=None, propiedades={})
    assert formato_splitter_label(d_sin_serie) == "Splitter #7 · 1x8 · AF"

    d_prefijable = SimpleNamespace(id=3, tipo_id=None, division="1x8", serie="FBT-9", propiedades={})
    assert formato_splitter_label(d_prefijable) == "Splitter: FBT-9 · 1x8 · AF"













