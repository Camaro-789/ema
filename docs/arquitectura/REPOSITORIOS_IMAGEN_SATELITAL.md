# Repositorios para comparar imágenes satelitales/aéreas

> **Fecha:** 2026-12-13
> **Zona de interés probada:** aproximadamente `7.766, -72.225` (Táchira).

## Conclusión corta

Leaflet no contiene imágenes: es un visor. El repositorio oficial
[`Leaflet/Leaflet`](https://github.com/Leaflet/Leaflet) permite conectar
proveedores distintos. La captura “Leaflet | Google” parece usar imágenes
atribuidas a Google, pero el pie de mapa no prueba por sí solo si la integración
está autorizada.

Para nuestro mapa de fibra, la necesidad no es solo ver la foto: los operadores
dibujan y guardan postes, cables y cajas sobre ella. Hay que comprobar que la
licencia permita mostrar la imagen en un producto y digitalizar datos propios.

## Repositorios revisados

| Repositorio/servicio | Qué contiene | ¿Resuelve Táchira? | Veredicto |
|---|---|---|---|
| [`Leaflet/Leaflet`](https://github.com/Leaflet/Leaflet) | Biblioteca de mapa JavaScript, BSD-2-Clause; no incluye imágenes. | No aplica. | Cambiar el visor no aumenta la resolución. |
| [`Esri/wayback`](https://github.com/Esri/wayback) y [`wayback-core`](https://github.com/Esri/wayback-core) | Visor/lógica para navegar distintas publicaciones históricas de Esri World Imagery y consultar fecha, proveedor y resolución. | Es la prueba más directa porque el mapa actual ya usa Esri. Hay que revisar la cobertura en el punto exacto. | Probar versiones de fechas distintas; una versión vieja a veces es más clara, pero no se garantiza. Mantener términos/atribución Esri. |
| [`hotosm/OpenAerialMap`](https://github.com/hotosm/OpenAerialMap) | Catálogo abierto de imágenes aéreas/satelitales contribuidas; el catálogo moderno usa STAC y TiTiler. Las licencias dependen de cada imagen; comúnmente CC-BY 4.0. | Se consultó STAC para bbox `-72.23,7.76,-72.22,7.77`: devolvió únicamente un DEM Copernicus de 30 m, no una imagen aérea en ese rectángulo. | No ofrece por ahora la foto que necesitamos en el punto. Revisar otra vez si se sube nuevo material. |
| [`konturio/oam-mosaic-map`](https://github.com/konturio/oam-mosaic-map) | Mosaico de imágenes OpenAerialMap con PostGIS/TiTiler. | Depende de que existan imágenes OAM para el área; actualmente no aparecen en la consulta. | No instalar todavía: no crea imágenes ni cobertura. |
| [`developmentseed/titiler`](https://github.com/developmentseed/titiler) | Servidor de teselas para GeoTIFF/COG/STAC. | No trae imagen de Táchira. | Útil si obtenemos una ortofoto propia o con licencia compatible. |
| [`versatiles-org/orthophotos`](https://github.com/versatiles-org/orthophotos) | Pipeline de mosaicos Sentinel-2 y ortofotos regionales abiertas. | Su detalle alto está principalmente en países europeos; el mosaico global Sentinel es demasiado grueso para tejados/cables. | No soluciona esta ubicación. |
| [`yuiseki/planetarble`](https://github.com/yuiseki/planetarble) | Fondo global abierto basado en Landsat/Sentinel, con overlays por área. | Datos globales de decenas de metros, no detalle de barrio. | No es alternativa visual al Google de la captura. |
| [`Leaflet.GridLayer.GoogleMutant`](https://gitlab.com/IvanSanchez/Leaflet.GridLayer.GoogleMutant) | Plugin que muestra Google Maps JS API dentro de Leaflet. | Podría permitir una **comparación visual** con API key/billing; no se ha integrado. | No elude términos. Google restringe trazar/digitalizar elementos basados en sus imágenes; no lo usaría en producción para dibujar FTTH sin autorización explícita. |

## Fuentes locales de Venezuela/Táchira encontradas

- **[Geoportal del estado Táchira](http://geoportal.tachira.gob.ve/)**: portal
  oficial con vialidad, centros poblados, hidrografía y capas/obras. No confirma
  públicamente que haya ortofoto urbana de alta resolución ni ofrece una licencia
  clara para usar sus capas en un producto. El portal no respondió en la prueba
  automatizada; hay que consultarlo manualmente.
- **[IGVSB – ortofotos 1:25.000 (WMS)](http://data.amerigeoss.org/dataset/servicio-wms-venezuela-instituto-geografico-de-venezuela-simon-bolivar-servicio-de-mosai-25-000)**:
  el catálogo de AmeriGEOSS anuncia un servicio WMS de mosaicos de ortofotos del
  Instituto Geográfico de Venezuela Simón Bolívar. La ficha no declara licencia
  abierta y el endpoint GetCapabilities no respondió durante la consulta. Es el
  candidato oficial local más interesante: confirmar cobertura Táchira, GSD y
  autorización de uso antes de integrarlo.
- **OpenAerialMap / STAC**: la consulta bbox para el barrio de la captura
  (`-72.23,7.76,-72.22,7.77`) devolvió un DEM Copernicus de 30 m, no una ortofoto
  de ese barrio. El catálogo contiene imágenes en otras zonas de Venezuela,
  pero eso no significa que cubra San Cristóbal.
- **Vantor Open Data / Venezuela**: se encontraron escenas de ~34–49 cm/pixel
  para algunas zonas y eventos de Venezuela. No se debe asumir que cubren Táchira:
  revisar el polígono/metadata de cada escena. Algunas colecciones de evento son
  CC-BY-NC y no se pueden usar en el software comercial; verificar licencia de
  cada item.

## Fuentes

- [FAQ oficial de Leaflet: proveedores de tiles](https://github.com/Leaflet/Leaflet/blob/main/FAQ.md): Leaflet es agnóstico respecto al proveedor y exige respetar sus términos.
- [Google Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies): clave, sesión, atribución, restricciones de almacenamiento y contenido derivado; las condiciones prohíben trazar/digitalizar elementos de la imagen.
- [OpenAerialMap](https://imagery.hotosm.org/browse): catálogo y buscador.
- [Geoportal Táchira](http://geoportal.tachira.gob.ve/).
- [Ficha AmeriGEOSS del WMS IGVSB 1:25.000](http://data.amerigeoss.org/dataset/servicio-wms-venezuela-instituto-geografico-de-venezuela-simon-bolivar-servicio-de-mosai-25-000).
- Consulta STAC usada para probar cobertura del área:  
  `https://api.imagery.hotosm.org/stac/search?bbox=-72.23,7.76,-72.22,7.77&limit=20`
- [Esri World Imagery Wayback](https://livingatlas.arcgis.com/wayback/): revisar fechas y metadatos de la imagen en el área.

## Recomendación

1. **Primero comparar Esri Wayback** en el punto concreto. Es la opción de menor
   riesgo técnico porque la app ya usa las teselas Esri.
2. Si sigue borroso, probar Mapbox u otro proveedor comercial en un prototipo
   aislado; comprobar antes resolución/captura/licencia en Táchira y costo.
3. Si se requiere detalle garantizado, contratar una ortofoto/aerofoto local con
   derechos expresos para usarla y dibujar datos de red encima.
4. No migrar MapLibre a Leaflet para resolver nitidez: el visor no es la fuente
   de imagen. El prototipo Leaflet usa la misma imagen Esri y solo sirve para
   comparar el comportamiento del renderer.

## Estado de la prueba visual

La vista previa Leaflet está en `frontend/leaflet-preview.html`. Usa Leaflet +
Esri, tiene selector Satélite/Calles y datos de muestra; no toca el mapa de la
aplicación. El mapa real continúa en MapLibre con Esri satélite al abrir.

En el sector probado, Esri World Imagery responde con imagen real hasta z18 y
con la tesela “Map data not yet available” (HTTP 200, JPEG pequeño) desde z19.
Por eso el source `satellite` de `map-style.json` limita `maxzoom` a 18 y tanto
la vista previa Leaflet como `wayback-compare.html` usan `maxNativeZoom: 18`.
El mapa puede acercarse más (hasta z21) mediante *overzoom*, sin pedir teselas
ausentes.

## Comparación Wayback (muestra local)

Vista preparada: `frontend/wayback-compare.html` (servida localmente en
`http://127.0.0.1:8061/wayback-compare.html` mientras corre el servidor de vista
previa). Compara el mapa actual a la izquierda con fechas Wayback a la derecha,
en el mismo centro. El selector permite elegir `2026-11-18`, `2026-05-28` y
`2024-12-12`.

Consulta de metadatos de Wayback a z18 en el punto probado:

- Publicación Wayback `2026-11-18`: fuente Vantor LG05, fecha de fuente
  `2025-11-01`, GSD `0.6 m/pixel`.
- Publicación Wayback `2026-05-28`: fuente Vantor WV03, fecha de fuente
  `2022-11-11`, GSD `0.6 m/pixel`.
- La etiqueta `2026-05-28` es la publicación del mosaico, **no** el día de la
  captura local. Su fuente de imagen es de 2022.
- En las teselas probadas, estas versiones devolvieron imagen a z18 y 404 a z19.
  Por eso el prototipo las limita a z18; se puede ampliar el zoom visualmente,
  pero no habría detalle nativo adicional.

La comparación muestra variación de color/fecha entre releases, pero no una
mejora clara de resolución frente al Esri actual: ambos metadatos son de
`0.6 m/pixel`. La captura `Google` del usuario aparenta tener más detalle (posible
fuente de ~0.3 m/pixel o aerofoto). La versión `2026-05-28` es además más antigua.

El servidor de vista previa es solo para local. Para abrirlo:

```powershell
cd frontend
python -m http.server 8061 --bind 127.0.0.1
```
