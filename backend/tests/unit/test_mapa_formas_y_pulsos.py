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
    capas = _texto("ui/src/lib/map/capas.ts")
    cats = _texto("ui/src/lib/map/categorias.ts")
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
    assert "ctx.modules.FTTHCapasMapa.asegurarCapasBase" in mapa
    assert "ctx.modules.FTTHCapasMapa.asegurarCapasEtiquetas" in mapa


def test_poste_cuadrado_redondeado_y_tamano_proporcional():
    iconos = _texto("frontend/js/ftth-iconos.js")
    bloque = iconos.split("function _generarCuadradoSDF", 1)[1].split("ctx.putImageData", 1)[0]
    assert "halfExtent = 10" in bloque
    assert "corner = 3" in bloque
    assert "Math.hypot(Math.max(px, 0), Math.max(py, 0))" in bloque
    assert "Math.sqrt(px * px + py * py)" not in bloque
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    capas = _texto("ui/src/lib/map/capas.ts")
    postes = capas.split("id: 'ftth-postes-layer'", 1)[1].split("paint:", 1)[0]
    assert "'icon-size': 0.75" in postes
    assert "'icon-image': 'ftth-shape-square'" in postes
    assert "'icon-anchor': 'center'" in postes
    assert "'icon-offset': [0, 0]" in postes
    assert "asegurarCapasBase" in mapa and "asegurarCapasEtiquetas" in mapa


def test_carpetas_filtra_nuevas_capas_de_cajas_y_mangas():
    carpetas = _texto("ui/src/islands/LayersIsland.tsx")
    # Consume la fuente única compartida; ya no duplica listas fallback.
    assert "legacy.FTTHCategoriasMapa" in carpetas
    assert "catsMapa.poste" in carpetas and "catsMapa.cajaManga" in carpetas
    assert "['poste', 'postes', 'post', 'pole', 'poles']" not in carpetas
    assert "ftth-cajas-mangas-layer" in carpetas
    assert "ftth-cajas-mangas-labels-layer" in carpetas
    assert "filterBaseCajasMangas" in carpetas
    assert "catsPoste" in carpetas


def test_categorias_y_pulsos_son_modulos_compartidos_cargados_antes_del_mapa():
    categorias = _texto("ui/src/lib/map/categorias.ts")
    capas = _texto("ui/src/lib/map/capas.ts")
    pulsos = _texto("ui/src/lib/map/pulsos.ts")
    otdr = _texto("frontend/js/mapa/ftth-otdr.js")
    trazado = _texto("frontend/js/mapa/ftth-trazado.js")
    seleccion = _texto("frontend/js/mapa/ftth-seleccion-elemento.js")
    colocacion = _texto("frontend/js/mapa/ftth-colocacion.js")
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    index = _texto("frontend/index.html")
    assert "export const FTTHCategoriasMapa = Object.freeze" in categorias
    assert "export const FTTHCapasMapa = Object.freeze" in capas
    assert "export const FTTHPulsosMapa = Object.freeze" in pulsos
    assert "global.FTTHOtdrMapa = Object.freeze" in otdr
    assert "global.FTTHTrazadoMapa = Object.freeze" in trazado
    assert "global.FTTHSeleccionMapa = Object.freeze" in seleccion
    assert not (RAIZ / "frontend" / "js" / "mapa" / "ftth-propiedades.js").exists()
    assert "FTTHPropiedadesMapa" not in mapa
    assert "openElementProperties" in mapa
    assert "global.FTTHColocacionMapa = Object.freeze" in colocacion
    assert "const catsMapa = ctx.modules.FTTHCategoriasMapa;" in mapa
    assert "ctx.modules.FTTHPulsosMapa.crear({ maxPulsos: 24 })" in mapa
    assert "ctx.modules.FTTHOtdrMapa.crear({" in mapa
    assert "ctx.modules.FTTHTrazadoMapa.crear({" in mapa
    assert "ctx.modules.FTTHSeleccionMapa.crear({" in mapa
    assert "ctx.modules.FTTHColocacionMapa.crear({" in mapa
    assert "ctx.modules.FTTHCapasMapa.asegurarCapasBase(map, srcId)" in mapa
    plugin = _texto("ui/vite-legacy-plugin.ts")
    for migrado in ("ftth-categorias.js", "ftth-capas.js", "ftth-pulsos.js"):
        assert not (RAIZ / "frontend" / "js" / "mapa" / migrado).exists()
        assert f"js/mapa/{migrado}" not in plugin
    for mod in ("ftth-otdr.js", "ftth-trazado.js", "ftth-seleccion-elemento.js",
                "ftth-colocacion.js"):
        assert plugin.index(f"js/mapa/{mod}") < plugin.index("js/mapa/ftth-mapa.js")
    assert "ftth-propiedades.js" not in plugin and "js/mapa/ftth-propiedades.js" not in index


def test_pulso_azul_doble_en_trazado_de_cables():
    pulsos = _texto("ui/src/lib/map/pulsos.ts")
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    colocacion = _texto("frontend/js/mapa/ftth-colocacion.js")
    assert "ftth-trazado-pulso-source" in pulsos
    assert "ftth-trazado-pulso-layer" in pulsos
    assert "for (let k = 0; k < 2; k++)" in pulsos
    assert "latido: k" in pulsos
    assert "circle-stroke-color': colorBorde" in pulsos
    assert "maxPulsos" in pulsos and "pulsos.size >= maxPulsos" in pulsos
    assert "FTTHPulsosMapa.crear({ maxPulsos: 24 })" in mapa
    # Cada clic en poste durante el trazado dispara el pulso.
    assert "_pulsarElemento(posteId)" in mapa
    assert "_pulsarElemento(feat.properties.id)" in colocacion
    # Salir del modo de colocación limpia y oculta el pulso.
    desactivar = colocacion.split("function desactivarModoColocacion", 1)[1].split("function showPlacementHint", 1)[0]
    assert "_detenerPulsosTrazado()" in desactivar
    assert "detenerPulsosTrazado: () => _detenerPulsosTrazado()" in mapa


def test_pulso_azul_en_ruta_de_fibra_desde_propiedades():
    mapa = _texto("frontend/js/mapa/ftth-mapa.js")
    seleccion = _texto("frontend/js/mapa/ftth-seleccion-elemento.js")
    assert "resaltarElemento(id)" in mapa
    resaltar = seleccion.split("async function resaltarElemento", 1)[1].split("function textoPuntosRuta", 1)[0]
    assert "lanzarPulso(`ruta:${numId}`, coord, 1500)" in resaltar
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
