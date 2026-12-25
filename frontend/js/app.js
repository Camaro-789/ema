// Táchira Map System - Main Application (MapLibre GL JS)
// Núcleo del mapa: inicialización, mapas base (teselas Google) y API de vistas.
// La interfaz flotante (buscador de coordenadas, selector de vista, rail y
// paneles) vive en islas React bajo ui/src/islands; aquí no se construye DOM.

// Borde legacy temporal: solo para motores congelados. No agregar usos nuevos;
// la guardia test_crear_fragmento_legacy_solo_puede_decrecer lo impide.
function crearFragmentoLegacy(html) {
    const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
    const frag = document.createDocumentFragment();
    while (doc.body.firstChild) frag.appendChild(doc.body.firstChild);
    return frag;
}

let map = null;
let vistaBaseActual = 'satellite';

function initMap() {
    window.map = map = new maplibregl.Map({
        container: 'map',
        style: 'map-style.json',
        center: [-72.225, 7.766],
        zoom: 17,
        minZoom: 8,
        maxZoom: 21,
        doubleClickZoom: false,
        attributionControl: false
    });
    map.on('error', event => console.error('MapLibre error:', event.error || event));
    map.addControl(new maplibregl.AttributionControl({
        customAttribution: 'MapLibre / Google'
    }));
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');

    let layersInitialized = false;
    const initializeMapLayers = () => {
        if (layersInitialized) return;
        if (!map.isStyleLoaded()) return;
        layersInitialized = true;
        map.resize();
        map.triggerRepaint();
        if (window.FTTHMapa && window.FTTHMapa.init) {
            window.FTTHMapa.init();
        }
        // El mapa abre en vista satelital simple de Google.
        setBasemap('satellite');
    };
    map.on('load', initializeMapLayers);
    map.on('style.load', initializeMapLayers);
}

function normalizarBasemap(type) {
    const valor = String(type || '').toLowerCase();
    if (valor === 'osm') return 'street';
    if (['hybrid', 'satellite', 'street', 'terrain'].includes(valor)) return valor;
    return 'hybrid';
}

function setBasemap(type) {
    if (!map) return;
    const vista = normalizarBasemap(type);
    vistaBaseActual = vista;
    try { localStorage.setItem('fibermap-basemap', vista); } catch (_) { /* sin storage */ }
    ['hybrid', 'satellite', 'street', 'terrain'].forEach(layer => {
        if (map.getLayer(`${layer}-tiles`)) {
            map.setLayoutProperty(`${layer}-tiles`, 'visibility', vista === layer ? 'visible' : 'none');
        }
    });
    window.dispatchEvent(new CustomEvent('ftth:basemap-cambiada', { detail: { vista } }));
}

window.FTTHBasemap = Object.freeze({
    aplicar: setBasemap,
    actual: () => vistaBaseActual,
});

// Initialize
window.addEventListener('DOMContentLoaded', initMap);
