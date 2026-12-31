"""Contratos del mapa: cajas/mangas circulares, postes cuadrados, pulso de trazado
y z-index del diálogo OTDR del armario."""
from __future__ import annotations

import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parents[3]


def _texto(rel: str) -> str:
    return (RAIZ / rel).read_text(encoding="utf-8")


def test_cajas_y_mangas_usan_circulo_nativo_sin_icono_svg():
    mapa = _texto("frontend/src/lib/map/mapa.ts")
    capas = _texto("frontend/src/lib/map/capas.ts")
    cats = _texto("frontend/src/lib/map/categorias.ts")
    for alias in ("cajanap", "caja", "cajas", "nap", "caja-nap", "caja_nap", "cto", "manga", "mangas"):
        assert f"'{alias}'" in cats
    assert "id: 'ftth-cajas-mangas-layer'" in capas
    assert "'circle-radius': 8.4" in capas
    assert "id: 'ftth-cajas-mangas-labels-layer'" in capas
    # La capa de iconos SVG ya no incluye la familia de cajas/mangas.
    bloque = capas.split("id: 'ftth-labels-layer'", 1)[1].split("paint:", 1)[0]
    assert "filtroFuera(CATS_CAJA_MANGA)" in bloque
    # Armario conserva su icono SVG.
    assert "'armario'" in cats
    assert "ftth-ico-" in bloque
    # El mapa delega la creación de capas al módulo compartido.
    assert "FTTHCapasMapa.asegurarCapasBase" in mapa
    assert "FTTHCapasMapa.asegurarCapasEtiquetas" in mapa


def test_poste_cuadrado_redondeado_y_tamano_proporcional():
    assert not (RAIZ / "frontend/js/ftth-iconos.js").exists()
    iconos = _texto("frontend/src/lib/map/iconos.ts")
    bloque = iconos.split("function _generarCuadradoSDF", 1)[1].split("ctx.putImageData", 1)[0]
    assert "halfExtent = 10" in bloque
    assert "corner = 3" in bloque
    assert "Math.hypot(Math.max(px, 0), Math.max(py, 0))" in bloque
    assert "Math.sqrt(px * px + py * py)" not in bloque
    mapa = _texto("frontend/src/lib/map/mapa.ts")
    capas = _texto("frontend/src/lib/map/capas.ts")
    postes = capas.split("id: 'ftth-postes-layer'", 1)[1].split("paint:", 1)[0]
    assert "'icon-size': 0.75" in postes
    assert "'icon-image': 'ftth-shape-square'" in postes
    assert "'icon-anchor': 'center'" in postes
    assert "'icon-offset': [0, 0]" in postes
    assert "asegurarCapasBase" in mapa and "asegurarCapasEtiquetas" in mapa


def test_carpetas_filtra_nuevas_capas_de_cajas_y_mangas():
    carpetas = _texto("frontend/src/islands/LayersIsland.tsx")
    # Consume la fuente única compartida; ya no duplica listas fallback.
    assert "legacy.FTTHCategoriasMapa" in carpetas
    assert "catsMapa.poste" in carpetas and "catsMapa.cajaManga" in carpetas
    assert "['poste', 'postes', 'post', 'pole', 'poles']" not in carpetas
    assert "ftth-cajas-mangas-layer" in carpetas
    assert "ftth-cajas-mangas-labels-layer" in carpetas
    assert "filterBaseCajasMangas" in carpetas
    assert "catsPoste" in carpetas


def test_categorias_y_pulsos_son_modulos_compartidos_cargados_antes_del_mapa():
    categorias = _texto("frontend/src/lib/map/categorias.ts")
    capas = _texto("frontend/src/lib/map/capas.ts")
    pulsos = _texto("frontend/src/lib/map/pulsos.ts")
    otdr = _texto("frontend/src/lib/map/otdr.ts")
    trazado = _texto("frontend/src/lib/map/trazado.ts")
    seleccion = _texto("frontend/src/lib/map/seleccion.ts")
    colocacion = _texto("frontend/src/lib/map/colocacion.ts")
    mapa = _texto("frontend/src/lib/map/mapa.ts")
    index = _texto("frontend/index.html")
    assert "export const FTTHCategoriasMapa = Object.freeze" in categorias
    assert "export const FTTHCapasMapa = Object.freeze" in capas
    assert "export const FTTHPulsosMapa = Object.freeze" in pulsos
    assert "export const FTTHOtdrMapa = Object.freeze" in otdr
    assert "export const FTTHTrazadoMapa = Object.freeze" in trazado
    assert "export const FTTHSeleccionMapa = Object.freeze" in seleccion
    assert not (RAIZ / "frontend" / "js" / "mapa" / "ftth-propiedades.js").exists()
    assert "FTTHPropiedadesMapa" not in mapa
    assert "openElementProperties" in mapa
    assert "export const FTTHColocacionMapa = Object.freeze" in colocacion
    assert "export const FTTHMapa =" in mapa
    assert "const catsMapa = FTTHCategoriasMapa" in mapa
    assert "FTTHPulsosMapa.crear({ maxPulsos: 24 })" in mapa
    assert "FTTHOtdrMapa.crear({" in mapa
    assert "FTTHTrazadoMapa.crear({" in mapa
    assert "FTTHSeleccionMapa.crear({" in mapa
    assert "FTTHColocacionMapa.crear({" in mapa
    assert "FTTHCapasMapa.asegurarCapasBase(map, srcId)" in mapa
    assert not (RAIZ / "frontend/vite-legacy-plugin.ts").exists()
    for migrado in (
        "ftth-categorias.js", "ftth-capas.js", "ftth-pulsos.js",
        "ftth-otdr.js", "ftth-trazado.js", "ftth-seleccion-elemento.js",
        "ftth-colocacion.js", "ftth-mapa.js",
    ):
        assert not (RAIZ / "frontend" / "js" / "mapa" / migrado).exists()
    assert not (RAIZ / "frontend" / "js" / "mapa").exists()
    assert "js/mapa/ftth-propiedades.js" not in index


def test_pulso_azul_doble_en_trazado_de_cables():
    pulsos = _texto("frontend/src/lib/map/pulsos.ts")
    mapa = _texto("frontend/src/lib/map/mapa.ts")
    colocacion = _texto("frontend/src/lib/map/colocacion.ts")
    assert "ftth-trazado-pulso-source" in pulsos
    assert "ftth-trazado-pulso-layer" in pulsos
    assert "for (let k = 0; k < 2; k++)" in pulsos
    assert "latido: k" in pulsos
    assert "circle-stroke-color': colorBorde" in pulsos
    assert "maxPulsos" in pulsos and "pulsos.size >= maxPulsos" in pulsos
    assert "FTTHPulsosMapa.crear({ maxPulsos: 24 })" in mapa
    # Cada clic en poste durante el trazado dispara el pulso.
    assert "_pulsarElemento(posteId)" in mapa
    assert "_pulsarElemento(featId)" in colocacion
    # Salir del modo de colocación limpia y oculta el pulso.
    desactivar = colocacion.split("function desactivarModoColocacion", 1)[1].split("function showPlacementHint", 1)[0]
    assert "_detenerPulsosTrazado()" in desactivar
    assert "detenerPulsosTrazado: () => _detenerPulsosTrazado()" in mapa


def test_pulso_azul_en_ruta_de_fibra_desde_propiedades():
    mapa = _texto("frontend/src/lib/map/mapa.ts")
    seleccion = _texto("frontend/src/lib/map/seleccion.ts")
    assert "resaltarElemento(id)" in mapa
    resaltar = seleccion.split("async function resaltarElemento", 1)[1].split("function textoPuntosRuta", 1)[0]
    assert "deps.lanzarPulso(`ruta:${numId}`, coord, 1500)" in resaltar
    # El mapa inyecta el lanzador del motor compartido en el módulo de selección.
    assert "lanzarPulso: (clave, coord, duracion) => _lanzarPulsoEnCoordenada(clave, coord, duracion)" in mapa
    # Ya no se usa el marcador DOM con clases CSS inexistentes (.radar-wave).
    for src in (mapa, seleccion):
        assert "_dispararRadarEnPunto" not in src
        assert "ftth-radar-beacon" not in src
        assert "radar-wave" not in src
    # Compensa el panel lateral real (PanelShell React) y el legacy.
    assert "function anchoPanelDerechoMapa" in seleccion
    assert '[data-shell="panel"]' in seleccion
    assert "panelAbierto" not in resaltar
    fiber = _texto("frontend/src/islands/FiberInspectorIsland.tsx")
    assert "data-route-node-id={node.id}" in fiber
    assert "resaltarElemento(nodeId)" in fiber


def test_dialogo_otdr_armario_por_encima_del_modal_nativo():
    # Los OTDR del armario (POP) y del diagrama lógico ya son islas React
    # (ModalShell, Z_LAYER.modal = 550000) por encima del modal nativo v25
    # (500000); el modal de información de Caja/Manga también usa ModalShell.
    # Ya no hacen falta overrides CSS por id.
    for rel in ("frontend/public/css/pop-diagrama.css", "frontend/public/css/pop-papel-dinamico.css"):
        css = _texto(rel)
        for viejo in ("#oz-pop-otdr-dialog", "#oz-diag-otdr-dialog", "#oz-v7-info-dialog"):
            assert viejo not in css, f"{rel} conserva el override obsoleto {viejo}"
    for rel, marca in (
        ("frontend/src/lib/pop/engineOtdr.ts", "openPopOtdr"),
        ("frontend/src/lib/diagrama/diagrama.ts", "openDiagramaOtdr"),
        ("frontend/src/lib/popPapel/panelDerecho.ts", "openOtdrCajaModal"),
    ):
        assert marca in _texto(rel), f"{rel} no delega su emergente en el motor React"
    assert "<ModalShell" in _texto("frontend/src/islands/PopOtdrModalIsland.tsx")
    assert "<ModalShell" in _texto("frontend/src/islands/DiagramaOtdrModalIsland.tsx")
    assert "const ContentDialog" in _texto("frontend/src/components/ui/confirm-dialog.tsx")
    zlayers = _texto("frontend/src/lib/ui/zLayers.ts")
    assert re.search(r"modal:\s*550000", zlayers)
