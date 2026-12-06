# Fase 3 — Puertos CTO, viabilidad y capa de clientes

## Backend

- Tabla `ftth_cliente_puertos`:
  - cliente, CTO/contenedor, puerto, estado (`activa`, `reservada`, `liberada`),
    fechas y notas.
  - Índice único parcial: un puerto no puede tener dos asignaciones activas o
    reservadas.
- Al asignar un puerto:
  - Se valida que el puerto exista y pertenezca al CTO.
  - Solo se permiten puertos `OUT` o `BIDI`.
  - El puerto debe estar `libre`.
  - El puerto pasa a `ocupado` (activa) o `reservado` (reserva).
- Al liberar:
  - La asignación pasa a `liberada`.
  - El puerto vuelve a `libre`.
- Al eliminar un cliente:
  - Se liberan sus puertos antes de borrar en cascada.
- Viabilidad:
  - `GET /api/clientes/viabilidad` calcula por distancia Haversine las CTOs
    con puertos libres dentro de un radio.
- Endpoints nuevos:
  - `GET /api/clientes/ctos?proyecto_id=...&solo_con_libres=true`
  - `GET /api/clientes/ctos/{elemento_id}/puertos`
  - `GET /api/clientes/viabilidad?proyecto_id=&lat=&lon=&radio_m=`
  - `GET/POST /api/clientes/{id}/puertos`
  - `PATCH /api/clientes/{id}/puertos/{asignacion_id}`
  - `POST /api/clientes/{id}/puertos/{asignacion_id}/liberar`

## Frontend

- Nueva pestaña **CTO / Puerto** en la ficha del cliente.
- Lista de puertos asignados con estado y acciones:
  - **Activar** una reserva.
  - **Liberar** un puerto.
- Formulario de asignación:
  - CTO con puertos libres.
  - Puerto disponible.
  - Estado: activa o reservada.
  - Notas.
- Panel de **viabilidad**:
  - Usa latitud/longitud del cliente.
  - Lista CTOs cercanas con puertos libres y distancia.
  - Botón “Usar” para seleccionar esa CTO.
- Mapa:
  - Capa `ftth-clientes-layer` con puntos coloreados por estado.
  - Popup con nombre, código, dirección y botón **Abrir ficha**.
  - Checkbox **Clientes** en el panel de capas.
- Al guardar/eliminar un cliente se refresca la capa del mapa.

## Pendiente para fases posteriores

- Asignar el puerto haciendo clic directamente en el mapa.
- Reserva temporal con expiración automática.
- Validación de capacidad por splitter/CTO con umbrales de saturación.
- Sincronización con OLT/ONU.
- Reportes de ocupación por CTO y por zona.
