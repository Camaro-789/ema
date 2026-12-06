# Fase 2 — Clientes / CRM

## Decisión de modelo

No se reutiliza la tabla legacy `clientes` (vacía y con otro contrato). Se crean
tablas nuevas con el prefijo del dominio:

- `ftth_clientes`
- `ftth_contratos`
- `ftth_onts`

`Ont.elemento_id` y `Ont.puerto_id` quedan preparados para la asignación de
puerto de CTO/splitter de la Fase 3.

## Backend

- CRUD de clientes por proyecto.
- Búsqueda por nombre, código, documento, teléfono, email o dirección.
- Filtro por estado: `prospecto`, `activo`, `suspendido`, `retirado`.
- Contratos por cliente: plan, estado, fechas, precio, moneda y notas.
- ONT/ONU por cliente: serie, modelo, MAC, estado, potencia dBm y notas.
- Eliminación en cascada de contratos y ONT al borrar el cliente.
- Auditoría: altas, cambios y bajas se registran; el cliente tiene historial.
- Roles: lectura puede consultar; escritura requiere `admin`, `ingeniero`,
  `supervisor` o `tecnico`.

## Frontend

- Nueva entrada **Clientes** en la barra lateral.
- Ventana maestro-detalle con búsqueda y filtro por estado.
- Ficha con pestañas: Datos, Contratos, ONT e Historial.
- Alta/edición/borrado de cliente.
- Alta/edición/borrado de contratos y ONT.
- Botón “Ver en el mapa” cuando el cliente tiene coordenadas.
- Mismos tokens visuales: cabecera navy, acento azul, formularios shadcn.

## API nueva

- `GET/POST /api/clientes`
- `GET/PATCH/DELETE /api/clientes/{id}`
- `GET /api/clientes/{id}/historial`
- `GET/POST /api/clientes/{id}/contratos`
- `PATCH/DELETE /api/clientes/{id}/contratos/{contrato_id}`
- `GET/POST /api/clientes/{id}/onts`
- `PATCH/DELETE /api/clientes/{id}/onts/{ont_id}`

## Pendiente para Fase 3

- Asignar un cliente a un puerto real de CTO/splitter.
- Validar ocupación y liberación de puerto.
- Análisis de viabilidad por dirección.
- Capa de clientes en el mapa y clustering.
