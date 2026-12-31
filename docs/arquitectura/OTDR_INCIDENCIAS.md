# Incidencias OTDR: registro, exportación y pulso en el mapa

> **Fecha:** 2026-12-19
> **Alcance:** ventana flotante de resultado OTDR, capa de pulso del mapa, tabla
> `ftth_eventos_otdr` y API `/api/otdr/eventos` (pensada también para la futura
> app móvil de técnicos).

## 1. Qué se implementó

### 1.1 Pulso visual de la falla en el mapa

`frontend/js/mapa/ftth-mapa.js` añade la capa `ftth-otdr-pulse-layer`:

- Anillo rojo (`#ef4444`) sobre el punto exacto de la falla, independiente del
  punto sólido y del halo estático.
- Animación tipo latido con `requestAnimationFrame` + `map.triggerRepaint()`:
  el anillo crece de 10 a 44 px y se desvanece en un ciclo continuo de 1.3 s;
  el punto central respira de 8 a 11.5 px y su halo de 16 a 24 px.
- El latido se muestra siempre mientras el OTDR esté activo (no se desactiva
  por configuración de animaciones del sistema, porque es la señal visual de la
  falla).
- `limpiarEventoOTDR()` detiene la animación (`cancelAnimationFrame`) y oculta
  `ftth-otdr-point-layer`, `ftth-otdr-glow-layer`, `ftth-otdr-pulse-layer` y
  `ftth-otdr-line-layer`; también vacía la fuente `ftth-otdr-source`.

No usa CSS sobre el DOM porque la marca es una capa WebGL/MapLibre: el pulso se
anima en las propiedades de pintura de la capa (`circle-radius`,
`circle-opacity`, `circle-stroke-opacity`).

### 1.2 Ventana OTDR: registrar y exportar

`frontend/src/islands/OtdrResultPopupIsland.tsx` ahora muestra:

- Coordenadas de la falla (`lat, lon`) y longitud total del cable.
- Botón **Registrar falla**: crea la incidencia en backend y muestra el código
  asignado (`EV-OTDR-<proyecto>-<secuencia>`) y su estado.
- Botón **Exportar KML**: si la incidencia aún no está registrada, la registra
  primero (toda exportación queda trazable) y descarga `EV-OTDR-...kml` desde el
  backend. El KML incluye:
  - Placemark del punto exacto de la falla.
  - Placemark de la traza recorrida medida (`LineString`) si existe.
  - Metadatos: código, estado, cable, distancia en metros/km, longitud total,
    atenuación teórica, ubicación entre postes/caja, extremos del tramo
    (caja/poste), postes anterior/siguiente, coordenadas, notas y fecha.
  - `LookAt` centrado en la falla para abrir Google Earth en la zona.
- Enlace **Exportar GeoJSON (app móvil)**: mismo registro, formato `FeatureCollection`
  con punto + traza, ideal para la app móvil/SIG.
- **Desactivar OTDR / Limpiar Marca** se mantiene y limpia mapa y animación.

El payload de `localizarEventoOTDR()` ahora envía al popup: `proyectoId`,
`cableId`, `longitudCableM`, `postePrev/posteNext`, `ruta` y `referencia`
(extremo A/B, extremo de inicio/fin según dirección de medición, nodo desde el
que se disparó y dirección A→B/B→A). Los datos salen del propio mapa
(`_currentFeatures`) y del cálculo de topología del cable.

### 1.3 Persistencia y API

Tabla `ftth_eventos_otdr` (modelo `backend/app/models/otdr_eventos.py`,
migración `0023_eventos_otdr`):

- Identidad/tenant/proyecto, `codigo` único por proyecto.
- Cable (`cable_id`, `cable_nombre`), tipo, severidad y estado operativo
  (`abierto`, `en_revision`, `en_reparacion`, `resuelto`, `descartado`).
- `distancia_m`, `longitud_cable_m`, `lat`, `lon`,
  `atenuacion_estimada_db`, `ubicacion_descripcion`.
- `poste_prev_id`, `poste_next_id`, `referencia_json`, `ruta_json`.
- `origen`, `notas`, `responsable`, `creado_por`, `creado_en`,
  `actualizado_en`.

Endpoints (`backend/app/api/otdr_eventos.py`, todos con auth y filtro tenant):

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/otdr/eventos?proyecto_id=&estado=&cable_id=` | Listar fallas del proyecto (app móvil, tablero) |
| POST | `/api/otdr/eventos` | Registrar falla localizada por OTDR |
| GET | `/api/otdr/eventos/{id}` | Detalle de una falla |
| PATCH | `/api/otdr/eventos/{id}` | Cambiar estado, severidad, notas, responsable |
| GET | `/api/otdr/eventos/{id}/export?formato=kml\|kmz\|geojson` | Exportar para campo o app |

La exportación KML/KMZ/GeoJSON se genera en el servidor (fuente única de
verdad), con `Content-Disposition` y sin exponer datos de otro tenant.

## 2. Criterio profesional: qué formato enviar al técnico

- **KML/KMZ** es el mejor formato para abrir en Google Earth, Avenza Maps,
  OsmAnd o Gaia GPS: el técnico ve el punto rojo, la traza y la descripción sin
  instalar nada. KMZ es preferible si se comparte por WhatsApp/correo porque es
  un único archivo comprimido.
- **GeoJSON** es el formato correcto para la app móvil propia y para
  integraciones SIG: es JSON estándar, ligero y fácil de consumir desde
  Flutter/React Native/MapLibre/Leaflet.
- **CSV/XLSX** queda para reportería administrativa, no para navegación de
  campo.
- Recomendación operativa: registrar primero la incidencia (con código), asignar
  responsable y luego compartir el enlace/archivo. Así el técnico no recibe un
  KML “suelto” sin trazabilidad y el estado se puede actualizar al cerrar la
  reparación.

## 3. Por qué registrar la falla (y no solo pintarla)

Una marca OTDR es una **medición**, no un activo de red. Si se borra al cerrar
la ventana se pierde el histórico, la evidencia de atención, el SLA y la
posibilidad de que la app móvil consulte fallas abiertas. El registro en
`ftth_eventos_otdr` permite:

- Historial por cable/proyecto y detección de fallas recurrentes.
- Estados y responsable para despacho y cierre.
- Exportación con código de incidencia para soporte y reportes.
- Base para la futura app móvil: `GET /api/otdr/eventos?proyecto_id=X&estado=abierto`
  y `PATCH /api/otdr/eventos/{id}` para cambiar estado/notas desde campo.

Siguiente evolución recomendada (no incluida aún): añadir enlace opcional a
`OrdenTrabajo`/`Cuadrilla` (crear orden de reparación desde la incidencia),
`clave_idempotencia` para sincronización offline, evidencias fotográficas
reutilizando `/api/operaciones/.../evidencias` y notificación push al técnico.

## 4. Verificación

- `backend/tests/unit/test_otdr_eventos.py`: alta, listado, detalle, edición,
  validaciones, KML/KMZ/GeoJSON.
- `backend/tests/unit/test_motor_estilo_ui.py`: contrato de UI y capa de pulso.
- `backend/tests/e2e/herramientas/verificar_otdr_diagrama.py`: flujo real
  caja → OTDR → punto rojo → pulso animado → registrar → exportar KML →
  desactivar/limpiar.
