# Análisis de Riesgo: Sincronización Masiva del Puente v25 (`conexiones-sincronizar`)

Este documento analiza los riesgos arquitectónicos y de integridad de datos del endpoint de sincronización en bloque `POST /api/elementos/{elem_id}/conexiones-sincronizar`, utilizado históricamente por el puente `pop-v25-mapolt-bridge.js`, y detalla las medidas de protección y la ruta de migración hacia la API nativa de Map OLT.

---

## 1. El Problema del Patrón "Borrar y Recrear" (Full-Wipe Sync)

El gestor POP en su versión HTML v25 operaba como una aplicación de página única aislada dentro de un `<iframe>`, manteniendo el estado de la red en memoria JavaScript (`connections = [...]`). Al pulsar el botón "GUARDAR", el puente ejecutaba:

1. Recolección de todas las conexiones visuales del lienzo.
2. Envío de un payload completo mediante `postMessage` al contenedor padre.
3. El backend recibía el conjunto completo y ejecutaba un borrado masivo de todas las conexiones existentes del contenedor (`DELETE FROM ftth_empalmes WHERE nodo_id = :id`).
4. Recreación de las conexiones recibidas a partir de los extremos resueltos.

### Riesgos Críticos de este Enfoque

1. **Riesgo de Pérdida Silenciosa de Datos:**
   Si una conexión no podía ser resuelta por discrepancias en las etiquetas textuales (e.g., `"BIDI-07"` vs `"ODF-01 Cara B"`), el endpoint anteriormente eliminaba las conexiones previas y omitía las no resueltas. El usuario creía haber guardado su topología, pero en la base de datos quedaban conexiones faltantes.
2. **Condiciones de Carrera y Sobreescritura Ciega (Falta de Concurrencia Optimista):**
   Si dos técnicos abrían el mismo armario al mismo tiempo, el último en presionar "GUARDAR" sobreescribía completamente los cambios del primero sin advertencia alguna.
3. **Falta de Idempotencia y Resiliencia de Red:**
   Una falla transitoria de conectividad HTTP durante la llamada dejaba el estado ambiguo o requería reintentos completos no idempotentes.
4. **Pérdida de Trazabilidad e Historial:**
   Al destruir y recrear identificadores de conexión (`FtthEmpalme.id`), se rompían referencias cruzadas, auditorías y metadatos históricos asociados a cada empalme individual.

---

## 2. Salvaguardas Implementadas (Fase B)

Para mitigar estos riesgos de forma definitiva sin romper compatibilidad durante la transición, se implementaron tres capas de defensa en `backend/app/api/ftth_logica.py`:

### A. Desconexión Automática (`HTTP 410 Gone`)
El endpoint valida la bandera global `POP_V25_ENABLED`:
```python
if not POP_V25_ENABLED:
    raise HTTPException(
        status_code=410,
        detail="El endpoint de sincronización masiva del puente v25 está desactivado (POP_V25_ENABLED=False). Usa la API nativa de conexiones."
    )
```
Cuando la integración v25 se desactiva, el endpoint queda completamente sellado, impidiendo que clientes desactualizados borren información.

### B. Control de Concurrencia Optimista (`HTTP 409 Conflict`)
El endpoint ahora exige y verifica el campo `base_revision`:
```python
base_revision = payload.get("base_revision")
if base_revision is not None and int(base_revision) != int(getattr(caja, "revision", 0) or 0):
    raise HTTPException(
        status_code=409,
        detail=f"Conflicto de revisión: el contenedor está en revisión {getattr(caja, 'revision', 0)} y se envió {base_revision}."
    )
```
Si otro usuario o proceso modificó el armario entre la carga y el guardado, la operación es abortada atómicamente, preservando la integridad de los datos.

### C. Atomicidad y Aumento de Revisión
Toda la operación se ejecuta dentro de una transacción estricta de base de datos; si cualquier extremo falla en resolverse, se produce un rollback completo sin alterar ninguna fila existente, y se incrementa de forma atómica la versión del elemento (`caja.revision = caja.revision + 1`).

---

## 3. Arquitectura Canónica Definitiva: API Nativa Unitaria

La arquitectura nativa (`frontend/js/pop/`) reemplaza por completo el patrón de sincronización masiva por operaciones granulares, atómicas e idempotentes provistas por `backend/app/api/contenedores.py`:

| Operación | Endpoint Nativo | Garantías |
| :--- | :--- | :--- |
| **Crear conexión individual** | `POST /api/contenedores/{id}/conexiones` | Valida reglas de dominio en tiempo real; idempotente vía `operation_id`; control de `base_revision` (409); solo crea el empalme solicitado. |
| **Eliminar conexión individual** | `DELETE /api/contenedores/{id}/conexiones/{cid}` | Libera exactamente los puertos involucrados; no afecta al resto de las conexiones del armario. |
| **Marcar origen de señal** | `POST /api/contenedores/{id}/origen` | Persistencia granular en `FtthConexionMeta`. |
| **Posiciones del lienzo** | `POST /api/contenedores/{id}/posiciones` | Desacoplado de la topología lógica; mover una tarjeta no toca conexiones ni fibras. |

Con esta arquitectura, el puente y el endpoint `conexiones-sincronizar` quedan confinados a modo de legado protegido y listos para ser desmantelados una vez concluida la validación de paridad.
