"""Guardia de la Herramienta "Herramientas de red" + ventana Informe.

Verifica los contratos declarativos (sin BD ni navegador):
  - El botón vive en `#herramientas-red-mount` (debajo del `+` del dock).
  - La isla se monta desde `islands-entry.tsx` y expone el puente.
  - La lógica pura de filtrado por polígono y las 15 pestañas existen.
  - El motor de dibujo usa cursor crosshair y las capas del mapa.
"""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
UI = RAIZ / "frontend" / "src"
INDEX = RAIZ / "frontend" / "index.html"


def _leer(rel: str) -> str:
    return (RAIZ / rel).read_text(encoding="utf-8")


def test_index_tiene_montaje_de_herramientas_en_la_barra_lateral():
    texto = INDEX.read_text(encoding="utf-8")
    assert 'id="left-rail-types-mount"' in texto
    assert 'id="map-tools-dock-mount"' in texto
    # Los accesos de Herramientas, Objetos y Etiquetas salieron de #sidebar-navy
    # al dock vertical propio; el dock legacy del mapa sigue retirado.
    assert 'id="techDock"' not in texto
    pos_sidebar = texto.index('<aside id="sidebar-navy"')
    pos_tipos = texto.index('id="left-rail-types-mount"')
    pos_nav_cierre = texto.index('</nav>', pos_sidebar)
    pos_dock = texto.index('id="map-tools-dock-mount"')
    assert pos_sidebar < pos_tipos < pos_nav_cierre < pos_dock
    assert 'id="herramientas-red-mount"' not in texto[pos_sidebar:pos_nav_cierre]
    assert 'id="object-dock-mount"' not in texto[pos_sidebar:pos_nav_cierre]
    # Sin onclick ni scripts inline (guardia existente).
    assert "onclick=" not in texto


def test_isla_montada_y_puente_expuesto():
    shell = _leer("frontend/src/app/AppShell.tsx")
    entry = _leer("frontend/src/islands-entry.tsx")
    controller = _leer("frontend/src/lib/app/appController.ts")
    adapters = _leer("frontend/src/lib/legacy/adapters.ts")
    assert "MapToolsDockIsland" in shell
    assert 'id="map-tools-dock-mount"' in shell
    assert "map-tools-dock-mount" in entry
    assert "openInforme" in controller and "openInformeDemo" in controller
    assert "ftth:informe-abrir" in controller
    assert "openInformeModal" in adapters


def test_accesos_usan_el_motor_del_rail_y_textos_completos():
    dock = _leer("frontend/src/islands/MapToolsDockIsland.tsx")
    assert "PanelShell" in dock
    assert "data-map-tools-dock" in dock
    assert "Etiquetas" in dock and "data-etiqueta-toggle" in dock
    assert "border border-black" not in dock

    isla = _leer("frontend/src/islands/HerramientasRedIsland.tsx")
    hook = _leer("frontend/src/islands/useHerramientasRed.tsx")
    assert "HerramientasDockPanel" in isla
    assert "Medir distancia" in isla and "Informe de área" in isla
    assert "data-rail-tool" in isla
    assert "border border-black" not in isla
    assert "5px 5px 0 #000000" not in isla
    assert "iniciarMedicion" in hook and "iniciarPoligono" in hook
    assert "cargarDatasetProyecto" in hook

    objetos = _leer("frontend/src/islands/ObjectDockIsland.tsx")
    assert "ObjetosDockPanel" in objetos and "ObjetosDockFooter" in objetos
    assert "Agregar objetos" in objetos and "data-cat" in objetos
    assert "Modo ilimitado" in objetos and "Guardar objetos" in objetos
    assert "border border-black" not in objetos
    assert "techPanel" not in objetos and "techDock" not in objetos


def test_funcion_pura_filter_features_by_polygon():
    geo = _leer("frontend/src/lib/informe/geo.ts")
    assert "export function filterFeaturesByPolygon" in geo
    assert "export function booleanPointInPolygon" in geo
    assert "export function booleanIntersects" in geo
    assert "export function poligonoEsValido" in geo
    assert "export function areaPoligonoM2" in geo
    assert "export function formatearDistancia" in geo
    assert "export function formatearArea" in geo


def test_quince_pestanas_en_orden_ozmap():
    tipos = _leer("frontend/src/lib/informe/types.ts")
    etiquetas = [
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
        "Cámaras de registro",
        "Ductos",
        "Equipos",
        "Regiones",
        "Pendientes",
    ]
    posiciones = [tipos.index(f'label: "{nombre}"') for nombre in etiquetas]
    assert posiciones == sorted(posiciones), "Las pestañas deben ir en el orden OZMap"


def test_modal_filtra_por_poligono_y_trae_acciones():
    modal = _leer("frontend/src/components/informe/InformeModal.tsx")
    assert "filterFeaturesByPolygon" in modal
    assert "resumenDelFiltro" in modal
    assert "Sin elementos" in _leer("frontend/src/components/informe/InformeGrid.tsx")
    for texto in (
        "Exportar",
        "Cambiar proyecto",
        "Herramientas",
        "Modificar",
        "Eliminar",
        "Recarga",
    ):
        assert texto in modal, f"Falta la acción {texto} en la barra inferior"
    assert "onRecargar" in modal  # Recarga re-consulta contra el polígono
    assert "window.confirm" not in modal and "window.prompt" not in modal


def test_columnas_de_cajas_pedidas():
    columnas = _leer("frontend/src/components/informe/columns.ts")
    for col in (
        "colorFibra",
        "colorTubo",
        "nivel",
        "capacidad",
        "puertosTotales",
        "puertosLibres",
        "enProyecto",
        "implementado",
        "certificado",
        "iluminado",
        "clientes",
        "reservados",
        "compartida",
        "direccion",
        "etiqueta",
        "cantidad",
        "pendientes",
        "comentarios",
        "proyecto",
        "creado",
        "acciones",
    ):
        assert f'id: "{col}"' in columnas, f"Falta la columna {col}"


def test_motor_dibujo_cursor_de_marcado_y_capas():
    motor = _leer("frontend/src/lib/informe/map-draw.ts")
    assert 'ponerCursor(map, "crosshair")' in motor
    assert "informe-dibujo-fuente" in motor
    assert "document.createElement(\"div\")" in motor  # etiquetas sin innerHTML
    assert "innerHTML" not in motor


def test_datos_mock_con_ejemplo_gen_1x8():
    mock = _leer("frontend/src/lib/informe/mock.ts")
    assert "GEN_1X8" in mock
    assert "CAJA 1X8 2DO" in mock
    assert "NAP 2LVL" in mock
    assert "MOCK_INFORME_POLIGONO" in mock


def test_ventana_modificar_atributos():
    modal = _leer("frontend/src/components/informe/ModificarAtributoModal.tsx")
    assert "Seleccione el atributo a modificar" in modal
    for opcion in ("Tipo", "Color", "Adicionar etiquetas", "Eliminar etiquetas"):
        assert f'etiqueta: "{opcion}"' in modal, f"Falta la opción {opcion} en Modificar"
    assert 'title="Modificar"' in modal
    assert "compactControls" in modal
    assert "api.updateElemento" in modal
    assert "api.getTipos" in modal and "api.getColores" in modal and "api.getEtiquetas" in modal
    assert '"/api/' not in modal  # usa el cliente api, sin rutas sueltas

    informe = _leer("frontend/src/components/informe/InformeModal.tsx")
    assert "<ModificarAtributoModal" in informe
    assert "setModificarAbierto(true)" in informe
    assert "alAplicarModificacion" in informe


def test_dataset_usa_rutas_existentes_y_bbox():
    dataset = _leer("frontend/src/lib/informe/dataset.ts")
    assert "/api/elementos/todos" in dataset
    assert "bbox=" in dataset
    assert "/api/clientes" in dataset
    assert "/api/reportes/ocupacion" in dataset


def test_ventana_flotante_compartida_y_popups_herramientas():
    popup = _leer("frontend/src/components/ui/tool-popup.tsx")
    assert "ShellHeader" in popup
    assert "data-shell={shell}" in popup
    assert "innerHTML" not in popup

    isla = _leer("frontend/src/islands/useHerramientasRed.tsx")
    for token in (
        "ToolPopup",
        'shell="medicion-window"',
        'shell="informe-zona-window"',
        'shell="zona-dibujo-window"',
        "Ver informe de zona",
        "Superficie estimada",
        "Cerrar y limpiar",
        "Esc retrocede",
    ):
        assert token in isla, f"useHerramientasRed no contiene {token}"
    # El informe ya no se abre automáticamente al cerrar el polígono: primero
    # aparece la ventana técnica con el botón "Ver informe de zona".
    assert "onFinalizar: (poligono, areaM2, puntos)" in isla
    assert "setInformeZona({ poligono, areaM2, puntos })" in isla
    assert 'data-action="ver-informe-zona"' in isla


def test_esc_retrocede_puntos_en_motor_de_dibujo():
    motor = _leer("frontend/src/lib/informe/map-draw.ts")
    assert "deshacer: () => boolean" in motor
    assert "function deshacer(): boolean" in motor
    assert motor.count("puntos.pop()") >= 2
    assert "if (!deshacer()) cancelar()" in motor
    assert "onFinalizar?.(total, cantidad)" in motor
    assert "opciones.onFinalizar(poligono, area, puntos.length)" in motor


def test_resumen_colocacion_y_descarte_de_provisionales():
    objetos = _leer("frontend/src/islands/useObjectDock.tsx")
    for token in (
        'shell="colocacion-window"',
        "Objetos colocados",
        "En esta sesión",
        "Finalizar colocación",
        'data-action="descartar-lote"',
        'data-action="guardar-lote"',
        "descartarPendientes",
        "ftth:colocacion-resumen",
    ):
        assert token in objetos, f"useObjectDock no contiene {token}"

    mapa = _leer("frontend/src/lib/map/mapa.ts")
    assert not (RAIZ / "frontend/js/mapa/ftth-mapa.js").exists()
    assert "function descartarPendientes(tempIds" in mapa
    assert "descartarPendientes," in mapa
    assert "getPendientes: () => _pendientesGuardar" in mapa
    assert "cancelarColocacionPorEscape" in mapa
    colocacion = _leer("frontend/src/lib/map/colocacion.ts")
    assert not (RAIZ / "frontend/js/mapa/ftth-colocacion.js").exists()
    assert "ftth:colocacion-resumen" in colocacion
    assert "appEvents.emit('ftth:colocacion-resumen'" in colocacion
    assert "loteColocado" in colocacion
    assert "cancelarColocacionPorEscape" in colocacion
