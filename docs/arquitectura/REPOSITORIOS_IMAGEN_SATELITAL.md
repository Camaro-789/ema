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

## Fuentes

- [FAQ oficial de Leaflet: proveedores de tiles](https://github.com/Leaflet/Leaflet/blob/main/FAQ.md): Leaflet es agnóstico respecto al proveedor y exige respetar sus términos.
- [Google Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies): clave, sesión, atribución, restricciones de almacenamiento y contenido derivado; las condiciones prohíben trazar/digitalizar elementos de la imagen.
- [OpenAerialMap](https://imagery.hotosm.org/browse): catálogo y buscador.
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
