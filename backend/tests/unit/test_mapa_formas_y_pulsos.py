"""Contratos del mapa: cajas/mangas circulares, postes cuadrados, pulso de trazado
y z-index del diálogo OTDR del armario."""
from __future__ import annotations

import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parents[3]


def _texto(rel: str) -> str:
    return (RAIZ / rel).read_text(encoding="utf-8")


def test_cajas_y_mangas_usan_circulo_nativo_sin_icono_svg():
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    assert "'cajanap', 'caja', 'cajas', 'nap', 'caja-nap', 'caja_nap', 'cto'" in mapa
    assert "'manga', 'mangas'" in mapa
    assert "id: 'ftth-cajas-mangas-layer'" in mapa
    assert "'circle-radius': 8.4" in mapa
    assert "id: 'ftth-cajas-mangas-labels-layer'" in mapa
    # La capa de iconos SVG ya no incluye la familia de cajas/mangas.
    bloque = mapa.split("id: 'ftth-labels-layer'", 1)[1].split("paint:", 1)[0]
    assert "_filtroCategoriaFuera(CATS_CAJA_MANGA)" in bloque
    # Armario conserva su icono SVG.
    assert "'armario'" in mapa
    assert "ftth-ico-" in bloque


def test_poste_cuadrado_redondeado_y_tamano_proporcional():
    iconos = _texto("frontend/js/ftth-iconos.js")
    bloque = iconos.split("function _generarCuadradoSDF", 1)[1].split("ctx.putImageData", 1)[0]
    assert "halfExtent = 10" in bloque
    assert "corner = 3" in bloque
    assert "Math.hypot(Math.max(px, 0), Math.max(py, 0))" in bloque
    assert "Math.sqrt(px * px + py * py)" not in bloque
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    postes = mapa.split("id: 'ftth-postes-layer'", 1)[1].split("paint:", 1)[0]
    assert "'icon-size': 0.75" in postes
    assert "'icon-image': 'ftth-shape-square'" in postes
    assert "'icon-anchor': 'center'" in postes
    assert "'icon-offset': [0, 0]" in postes


def test_carpetas_filtra_nuevas_capas_de_cajas_y_mangas():
    carpetas = _texto("frontend/js/ftth-carpetas.js")
    assert "FTTHMapa.categorias" in carpetas
    assert "ftth-cajas-mangas-layer" in carpetas
    assert "ftth-cajas-mangas-labels-layer" in carpetas
    assert "filterBaseCajasMangas" in carpetas
    assert "catsPoste" in carpetas


def test_pulso_azul_doble_en_trazado_de_cables():
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    assert "ftth-trazado-pulso-source" in mapa
    assert "ftth-trazado-pulso-layer" in mapa
    assert "_pulsosTrazado" in mapa
    assert "_buclePulsosTrazado" in mapa
    assert "_detenerPulsosTrazado" in mapa
    assert "for (let k = 0; k < 2; k++)" in mapa
    assert "latido: k" in mapa
    assert "circle-stroke-color': '#0ea5e9'" in mapa
    # Cada clic en poste durante el trazado dispara el pulso.
    assert "_pulsarElemento(posteId)" in mapa
    assert "_pulsarElemento(feat.properties.id)" in mapa
    # Salir del modo de colocación limpia y oculta el pulso.
    desactivar = mapa.split("function desactivarModoColocacion", 1)[1].split("function showPlacementHint", 1)[0]
    assert "_detenerPulsosTrazado()" in desactivar


def test_pulso_azul_en_ruta_de_fibra_desde_propiedades():
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    resaltar = mapa.split("async function resaltarElemento", 1)[1].split("const DEFAULT_DEFS", 1)[0]
    assert "_lanzarPulsoEnCoordenada(`ruta:${numId}`, coord, 1500)" in resaltar
    # Ya no se usa el marcador DOM con clases CSS inexistentes (.radar-wave).
    assert "_dispararRadarEnPunto" not in mapa
    assert "ftth-radar-beacon" not in mapa
    assert "radar-wave" not in mapa
    # Compensa el panel lateral real (PanelShell React) y el legacy.
    assert "function _anchoPanelDerechoMapa" in mapa
    assert '[data-shell="panel"]' in mapa
    assert "panelAbierto" not in resaltar
    fiber = _texto("ui/src/islands/FiberInspectorIsland.tsx")
    assert "data-route-node-id={node.id}" in fiber
    assert "resaltarElemento(nodeId)" in fiber


def test_dialogo_otdr_armario_por_encima_del_modal_nativo():
    for rel in ("frontend/css/pop-diagrama.css", "frontend/css/pop-papel-dinamico.css"):
        css = _texto(rel)
        m = re.search(r"#oz-pop-otdr-dialog[^{]*\{[^}]*z-index:\s*(\d+)\s*!important", css)
        assert m is not None, f"Falta regla z-index del diálogo OTDR en {rel}"
        assert int(m.group(1)) > 500000
    css_pop = _texto("frontend/css/pop-diagrama.css")
    m_diag = re.search(r"#oz-diag-otdr-dialog[^{]*\{[^}]*z-index:\s*(\d+)\s*!important", css_pop)
    assert m_diag is not None and int(m_diag.group(1)) > 500000
