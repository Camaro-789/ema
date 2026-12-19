# Mapas base: satélite vivo, Google y alternativas

> **Fecha:** 2026-12-13
> **Estado:** el mapa usa MapLibre GL y el satélite de **Esri World Imagery**,
> ahora con ajuste de color para un look más vivo.

## 1. Qué usa hoy el software

`frontend/map-style.json`:

- **Calles:** OpenStreetMap.
- **Satélite:** Esri World Imagery (`server.arcgisonline.com`).
- **Relieve:** Esri World Topo.
- Se puede cambiar desde el botón de capas del mapa.

**Límite de zoom del satélite:** en Táchira, Esri World Imagery tiene imagen
nativa hasta **z18**; a partir de z19 devuelve la tesela “Map data not yet
available”. Por eso el source `satellite` de `map-style.json` tiene
`"maxzoom": 18`: MapLibre hace *overzoom* de la última tesela válida aunque el
mapa llegue a z21, sin mostrar el aviso de datos no disponibles. Si se cambia de
proveedor, se debe poner su `maxzoom` nativo real.

El satélite lleva ajuste de color en MapLibre:

```json
"raster-saturation": 0.32,
"raster-contrast": 0.14,
"raster-brightness-min": 0.04
```

Eso da el aspecto más brillante/vivo, sin cambiar de proveedor ni usar claves.

## 2. ¿Se puede usar Google Maps directamente?

No se deben copiar los tiles no documentados de Google
(`mt1.google.com/vt/...`) en MapLibre/Leaflet: no es el acceso oficial y puede
incumplir sus términos.

Leaflet documenta el plugin GoogleMutant, que carga Google Maps mediante la API
oficial. Eso permite una prueba visual con clave, sesión y facturación, sujeto a
los términos de Google. Pero Google restringe trazar o digitalizar elementos
basándose en sus imágenes. Como este sistema dibuja la red FTTH sobre el mapa,
no lo usaría en producción sin autorización explícita para ese uso.

Opciones oficiales:

1. **Google Maps JavaScript API** (con clave y facturación). Es otro motor
   (Leaflet/Google), no MapLibre; implicaría reescribir el mapa y aceptar costos.
2. **Google Map Tiles API** (2D/3D) con clave, sesión y facturación. Se puede
   consumir como raster, pero la integración con MapLibre no es oficial y el
   costo/terminos son los de Google.

La nitidez depende de la cobertura/resolución local, no de Leaflet. Nuestro
satélite actual es Esri; se puede revisar Esri Wayback para encontrar si una
versión previa está más clara. El análisis de proveedores/repositorios y la
consulta de cobertura OAM están en
[`REPOSITORIOS_IMAGEN_SATELITAL.md`](./REPOSITORIOS_IMAGEN_SATELITAL.md).

## 3. Alternativas si quieres imágenes más nuevas o vivas

| Proveedor | Costo | Cómo se usa |
|---|---|---|
| **Esri World Imagery** (actual) | Sin clave para este uso, con atribución | Ya está |
| **MapTiler Satellite** | Plan gratis con límite / pago | Pegar URL con tu clave en `map-style.json` |
| **Mapbox Satellite** | Pago (crédito gratis) | Pegar URL con token |
| **Bing/Microsoft** | Clave + pago | Requiere integración |
| **Google** | Clave + facturación | API oficial; otro motor o Map Tiles API |
| **Sentinel-2 cloudless** | Gratis | Menos detalle urbano |

## 4. Cómo cambiar de proveedor (cuando tengas clave)

En `frontend/map-style.json`, cambia solo la URL del source `satellite`:

```json
"satellite": {
  "type": "raster",
  "tiles": ["https://TU_PROVEEDOR/{z}/{x}/{y}?key=TU_CLAVE"],
  "tileSize": 256,
  "maxzoom": 18
}
```

`maxzoom` es el nivel máximo de tesela **nativa** del proveedor. Si se deja por
encima del disponible, MapLibre pedirá teselas inexistentes (404 o el aviso
“Map data not yet available” de Esri).

No hace falta tocar el resto del software. Si el proveedor usa otro esquema de
URL (`{z}/{y}/{x}` como Esri), respeta ese orden.

## 5. Cómo ajustar el look sin cambiar de proveedor

En la capa `satellite-tiles` puedes probar:

- `raster-saturation`: `0` normal, `0.3–0.6` más vivo.
- `raster-contrast`: `0.1–0.3` más definido.
- `raster-brightness-max`: `0.95–1.0`.
- `raster-hue-rotate`: grados, para corregir tono.

## 6. Vista previa con Leaflet (prototipo)

Para comparar sin tocar el mapa actual:

1. Arranca la app normalmente.
2. Abre `http://127.0.0.1:8000/leaflet-preview.html`.

Ese archivo (`frontend/leaflet-preview.html`) usa **Leaflet 1.9**, la misma imagen
satelital de Esri, capas Calles/Satélite, zoom, escala y datos de ejemplo.
El filtro CSS de saturación/contraste simula el look “vivo”.
El mapa real sigue siendo MapLibre; la vista previa no reemplaza nada.

Capturas:
- Mapa actual: `docs/depuracion/permisos_faseC/08_mapa_default_satelite.png`
- Vista previa Leaflet: `docs/depuracion/permisos_faseC/09_leaflet_preview.png`

## 7. Recomendación

- **Ahora:** quedarnos con Esri + ajuste de color (ya aplicado).
- **Si más adelante** quieres imágenes más recientes: contratar MapTiler/Mapbox
  (planes gratis pequeños) y cambiar solo la URL.
- **Google:** solo si aceptas clave, facturación y otro motor; no es necesario
  para el resultado visual que buscas.

## 7. Atribución

Mantén el texto de atribución del proveedor (Esri/OSM) en el mapa. Es parte de
las condiciones de uso y ya está configurado.

## 8. Resultado Wayback en el sector probado

Se preparó `frontend/wayback-compare.html` para comparar el Esri actual y
Wayback en el mismo centro. Metadatos de Esri Wayback a nivel z18:

- Release `2026-11-18`: Vantor LG05, fuente fechada `2025-11-01`, GSD `0.6 m`.
- Release `2026-05-28`: Vantor WV03, fuente fechada `2022-11-11`, GSD `0.6 m`.
- Esri Wayback devolvió tesela a z18 y 404 a z19 en el tile consultado. El límite
  es disponibilidad/resolución de la imagen, no Leaflet.

La versión `2026-05-28` puede verse con otro tono/contraste, pero no trae más
resolución que la actual en este punto y su imagen es más antigua. Para la
comparación visual, inicia el servidor local de vista previa y abre
`http://127.0.0.1:8061/wayback-compare.html`.
