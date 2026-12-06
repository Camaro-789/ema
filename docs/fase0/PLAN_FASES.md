# Plan de implementación por fases

> Objetivo: convertir MapOLT/FiberMap en un OZmap completo sin romper las
> visuales actuales y eliminando progresivamente el código HTML/CSS/JS "a pata".

## Regla de oro

**No se reescribe la UI de golpe.** Cada módulo se migra como una rebanada
vertical:

1. Modelo + migración.
2. Dominio + validaciones.
3. API + esquema Pydantic + tests.
4. Isla React con el design system existente.
5. Comparación visual antes/después.
6. Flag de activación y checklist manual.

El código legado se congela y se elimina **solo** cuando su reemplazo pasa la
comparación visual y las pruebas.

## Fase 0 — Base segura (sin cambios visuales)

- [x] Respaldo del trabajo en curso en la rama `respaldo-antes-fases`.
- [x] Línea base de tests y build registrada en `docs/fase0/BASELINE.md`.
- [x] `alembic` agregado a `backend/requirements.txt`.
- [x] Dependencias de desarrollo y opcionales separadas.
- [x] `CORS_ORIGINS` configurable por entorno.
- [x] Docker multi-stage con frontend clásico + islas compiladas.
- [x] `.env.example` y `.dockerignore`.
- [x] Aviso de salida si hay objetos del mapa sin guardar.
- [ ] Validar Docker en una máquina con Docker (no disponible en este entorno).
- [ ] Revisar `.env.example` con el equipo y decidir valores de producción.

**Criterio de aceptación:** tests y build en verde, sin cambios de UI.

## Fase 1 — Identidad, roles y auditoría

- Login (JWT propio al inicio).
- Usuarios, roles: admin, ingeniero, técnico, supervisor, solo lectura.
- `tenant_id` si el producto será SaaS multiempresa.
- Tabla de auditoría real y endpoint de historial.
- Sustituir el historial/fotos falsos del frontend por datos reales.
- Tests de permisos y de auditoría.

**Criterio de aceptación:** un usuario sin permiso no puede escribir; cada
cambio queda registrado con usuario, fecha y entidad.

## Fase 2 — Clientes y CRM

- `Cliente`: nombre, documento, contacto, dirección, coordenadas, estado.
- `Contrato`/`Servicio`: plan, estado, fechas.
- `ONU/ONT`: serie, modelo, MAC, estado.
- Ficha de cliente y búsqueda por nombre, dirección, contrato, IP o puerto.
- Tests de creación, búsqueda y relación con la red.

**Criterio de aceptación:** se puede crear un cliente y verlo en el mapa y en
su ficha, sin tocar la tabla legacy `clientes`.

## Fase 3 — Puertos CTO y viabilidad

- Asignación cliente → puerto de CTO/splitter.
- Ocupación, reserva y liberación de puertos.
- Análisis de viabilidad por dirección: cobertura y puerto disponible.
- Capa de clientes en el mapa.
- Reporte de ocupación por CTO.

**Criterio de aceptación:** asignar un cliente ocupa el puerto; liberarlo lo
deja disponible; la viabilidad responde con datos reales.

## Fase 4 — Operaciones de campo

- Órdenes de trabajo: instalación, reparación, retiro, inspección.
- Cuadrillas, agenda, prioridad y SLA.
- Evidencias (fotos), checklist y firma.
- PWA con modo offline.
- Tablero de cumplimiento.

**Criterio de aceptación:** una orden se crea, se asigna, se ejecuta desde el
móvil y queda auditada.

## Fase 5 — Reportes y exportación real

- Exponer `validacion-red` en la UI.
- Reportes de ocupación, capacidad, cobertura y salud de red.
- Exportación real desde la BD: GeoJSON, KML/KMZ, CSV, PDF, Excel.
- Importador con mapeo de columnas, vista previa y persistencia.
- Reportes programados.

**Criterio de aceptación:** "Exportar red" exporta la red real, no solo capas
importadas.

## Fase 6 — Integración OLT/ONT

- Adaptador para el fabricante disponible (Huawei, ZTE, Nokia, Fiberhome).
- Inventario de ONU/ONT, estado y potencia.
- Alarmas y sincronización documentado vs real.
- Aprovisionamiento y baja.

**Criterio de aceptación:** una OLT de laboratorio sincroniza puertos y ONUs
sin intervención manual.

## Fase 7 — Limpieza visual y técnica

- Consolidar los motores POP en uno solo.
- Eliminar `pop_gestor_v25.html`, puente y motores duplicados cuando la paridad
  esté probada.
- Migrar CSS legado a tokens/Tailwind por pantalla.
- Eliminar módulos y botones falsos.
- PostGIS, paginación y tiles si el volumen lo exige.

**Criterio de aceptación:** una sola implementación por pantalla, sin código
muerto y con comparación visual aprobada.

## Cómo probamos cada fase

- `python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"`
- `cd ui && npm.cmd run build`
- Capturas antes/después de las pantallas tocadas.
- Checklist manual del módulo.
- No se mergea una fase sin aprobación manual.
