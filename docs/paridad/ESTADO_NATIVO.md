# Estado Nativo del Armario / POP (Auditoría Integral con Evidencia)

> **Fecha:** 2026-11-12  
> **Rama:** `nativo-armario`  
> **Hash base de datos real:** `backend/tachira_maps.db` (SHA256: `426980399f69c64a36fe6262b157212eebadf44982a8fccf49cab034b7a81cb3` - Intacta, solo lectura)  
> **Hash HTML v25:** `frontend/pop_gestor_v25.html` (SHA256: `33cba4318d4c5faf2c02cdf9fa55ef6d42a94e36b6094469a9e3c71352c91acc` - Intacto)  
> **Puente y papel:** `frontend/js/pop-v25-mapolt-bridge.js` y `frontend/js/ftth-pop-papel.js` (Intactos, sin modificaciones lógicas)

---

## 1. Flags: Valor actual, por defecto y persistencia del camino iframe/bridge

### Evidencia:
* **`backend/app/config.py`**:
  - `POP_V25_ENABLED = bandera("POP_V25_ENABLED", True)` (Línea 31).
  - `POP_NATIVO_EN_ARMARIO = bandera("POP_NATIVO_EN_ARMARIO", True)` (Línea 35).
* **`frontend/js/ftth-flags.js`**:
  - `const POR_DEFECTO = { pop_v25_enabled: true, pop_nativo_en_armario: true, version_contrato_diagrama: 1 };` (Línea 17).
* **Commit que introdujo los interruptores**:
  - `POP_V25_ENABLED`: Commit `1c1d7e3` (*feat(flags): interruptor POP_V25_ENABLED y prueba que fija el SHA256 de la plantilla v25*).
  - `POP_NATIVO_EN_ARMARIO`: Commit `a1c9bed` (*feat(fase5): el armario usa el modulo nativo por interruptor (puente apagado, no borrado) + diseno de contenedores*).

### ¿Sigue existiendo el camino del iframe/bridge detrás de la flag?
**SÍ, SIGUE EXISTIENDO Y ESTÁ 100% OPERATIVO.**
* En `frontend/js/pop/entrada.js` (Líneas 549–562):
  ```javascript
  function hookPopPapel() {
    if (window.FTTHPopPapel && typeof window.FTTHPopPapel.abrir === 'function' && !window.FTTHPopPapel.__nativoHooked) {
      const origAbrir = window.FTTHPopPapel.abrir;
      window.FTTHPopPapel.abrir = function (id, opciones) {
        const cat = String((opciones && opciones.categoria) || '').toLowerCase();
        if (window.FTTH_FLAGS && window.FTTH_FLAGS.pop_nativo_en_armario && cat === 'armario') {
          return abrir(id, opciones); // Abre el módulo nativo
        }
        return origAbrir.apply(this, arguments); // Abre el iframe original con pop_gestor_v25.html y pop-v25-mapolt-bridge.js
      };
      window.FTTHPopPapel.__nativoHooked = true;
    }
  }
  ```
* En `frontend/js/ftth-pop-papel.js` (Líneas 221–254), el código que genera `<iframe class="pop-paper-v25-frame" src="pop_gestor_v25.html?nodo_id=...">` e inyecta `js/pop-v25-mapolt-bridge.js` está intacto.
* Para conmutar al camino del iframe para pruebas o comparaciones:
  - En backend: iniciar con variable de entorno `POP_NATIVO_EN_ARMARIO=0`.
  - En frontend (en consola): `window.FTTH_FLAGS.pop_nativo_en_armario = false;`

---

## 2. Ubicación de archivos congelados y SHA256

| Archivo | Ubicación en Disco | SHA256 Actual | Estado |
| :--- | :--- | :--- | :--- |
| `pop_gestor_v25.html` | `frontend/pop_gestor_v25.html` | `33cba4318d4c5faf2c02cdf9fa55ef6d42a94e36b6094469a9e3c71352c91acc` | **Intacto y congelado** (coincide exactamente con la regla). |
| `pop-v25-mapolt-bridge.js` | `frontend/js/pop-v25-mapolt-bridge.js` | `4b1f78c29ccd13b984214abe25d909e37d4568eaf44f32110cc127e82aaed7ae` | **Intacto**, preservado sin cambios lógicos. |
| `ftth-pop-papel.js` | `frontend/js/ftth-pop-papel.js` | `546eca7f3a7b2155568b49b3c9ada21ca2bc94030d99c2361b6f8db603607e1c` | **Intacto**, preservado sin cambios lógicos. |

---

## 3. Existencia y contenido de Documentación de Paridad

* **`docs/paridad/MATRIZ_PARIDAD.md`**:
  - **Existe** (15.462 bytes).
  - Contiene el inventario exhaustivo de 38 funciones y reglas divididas en:
    1. Inventario de Capacidades del HTML v25.
    2. Taxonomía de Errores y Validaciones del Servidor.
    3. Resumen Cuantitativo de Paridad: 38/38 características en estado **Igual** (0 faltantes, 0 parciales).
* **`docs/paridad/INFORME_PARIDAD.md`**:
  - **Existe** (7.071 bytes).
  - Documenta los resultados de las pruebas lado a lado realizadas sobre copia de base de datos (`data/tachira_maps_paridad_test.db`), tiempos de renderizado, y capturas comparativas en `docs/paridad/capturas/`.

---

## 4. P-009: Reglas de Cadena en Dominio y Vectores Dorados

### ¿Están las reglas en `backend/app/domain`?
* **SÍ**: Están implementadas en:
  - `backend/app/domain/reglas.py`: funciones `validar_conexion`, `cadena_de`, `origenes_en`, `dominios_activos`, `dominio_de_cadena`.
  - Se aplican en los endpoints de conexión a través de `backend/app/domain/servicios.py` (función `conectar`, línea 806: `resultado = reglas.validar_conexion(a, b, ctx)`).
  - Rechaza con código 400 y mensaje en español si se intenta cerrar un lazo/bucle (`sin_lazos`), tener múltiples orígenes (`un_solo_origen`), mezclar dominios (`dominios_no_se_mezclan`), o conectar puertos ocupados (`puerto_libre`).

### ¿Existen los vectores dorados de cadenas y su prueba de igualdad?
* **SÍ**:
  - Archivo de vectores: `backend/tests/vectores/vectores_cadenas.json` y `backend/tests/vectores_cadenas.json` (generado por `backend/tests/e2e/herramientas/generar_vectores_cadenas_energia.py` ejecutando el HTML v25 con Playwright).
  - Prueba automatizada: `backend/tests/vectores/test_cadenas_energia_vectores.py::test_vector_cadena` (evalúa cada caso contra `app.domain.reglas.validar_conexion`).

---

## 5. P-008: Cálculo de Energía (dBm) en Servidor y Vectores

### ¿La energía se calcula en el servidor?
* **SÍ**:
  - Implementado en `backend/app/domain/reglas.py` (`calcular_energia`) y en `backend/app/domain/trazabilidad_optica.py` (`trazar_luz_direccional` / `calcular_energia_contenedor`).
  - El endpoint `GET /api/contenedores/{id}/diagrama` entrega la energía calculada por el servidor en la clave `energia`.

### ¿Existen los vectores dorados de energía y su prueba?
* **SÍ**:
  - Archivo de vectores: `backend/tests/vectores/vectores_energia.json` y `backend/tests/vectores_energia.json`.
  - Prueba automatizada: `backend/tests/vectores/test_cadenas_energia_vectores.py::test_vector_energia` (verifica que la potencia teórica calculada por el backend coincida exactamente con la calculada por el oráculo HTML v25 con tolerancia `< 0.05 dBm`).

---

## 6. Estado del endpoint `conexiones-sincronizar`

* **Ubicación**: `backend/app/api/ftth_logica.py` (Línea 3471).
* **¿Sigue activo?**: SÍ, para mantener retrocompatibilidad con el modo congelado del puente v25.
* **¿Quién lo llama ahora?**:
  1. `frontend/js/ftth-pop-papel.js` (Línea 486) cuando corre en modo puente/iframe (`pop_nativo_en_armario = false`).
  2. `frontend/js/pop/v25-nativo.js` (Línea 46) si se utiliza la conmutación al motor nativo v25 alternativo.
  *(El módulo nativo principal `frontend/js/pop/entrada.js` NO lo utiliza; utiliza `POST /api/contenedores/{id}/conexiones` y `DELETE /api/contenedores/{id}/conexiones/{cid}` con la API REST atómica).*
* **¿Está protegido?**:
  - **Protección 410 (Gone)**: `if not POP_V25_ENABLED: raise HTTPException(status_code=410, detail="...")` (Líneas 3474–3478).
  - **Protección 409 (Conflict)**: `if base_revision is not None and int(base_revision) != int(getattr(caja, "revision", 0) or 0): raise HTTPException(status_code=409, detail="Conflicto de revisión...")` (Líneas 3480–3485).
  - **Protección atómica y respaldo transaccional**: Resuelve TODOS los extremos antes de tocar la base de datos; si alguno no existe, falla con 400 sin borrar conexiones previas (Líneas 3537–3550).
* **Documentación**: Registrado detalladamente en `docs/RIESGO_SYNC_PUENTE.md`.

---

## 7. Propagación de Luz Caja NAP ↔ Armario

* **¿Qué endpoint calcula la potencia?**:
  - **EL SERVIDOR**: Endpoint `GET /api/traza-luz?direccion=left&fibra_id=...` (en `backend/app/api/ftth_logica.py:3809` llamando a `app.domain.trazabilidad_optica.trazar_luz_direccional`).
  - El servidor inspecciona el grafo global de la base de datos, calcula la atenuación acumulada por splitter (ITU-T G.671), conectores (0.3 dB) y empalmes (0.1 dB), y devuelve `fibras_ids`, `puertos_ids`, `empalmes_ids`, `cable_ids`, `nodos_ids` y la potencia teórica en dBm.
* **¿Hay prueba automatizada del flujo completo?**:
  - Inicialmente se probó manualmente y con un script de verificación en `scratch/test_luz_caja_a_armario.py`.
  - En la Parte 2 se consolida como prueba unitaria/E2E Playwright permanente en `backend/tests/e2e/test_flujo_luz_caja_armario.py`.

---

## 8. Filas de la Matriz de Paridad en "Parcial/Falta" y Funciones del HTML v25

* **Filas en "Parcial/Falta" en `MATRIZ_PARIDAD.md`**: **0 filas**. Todas las 38 funciones están auditadas en estado **Igual**.
* **Diferencias arquitectónicas documentadas**:
  1. *Deshacer / Rehacer local (`Undo/Redo` en memoria)*: En v25 era un stack JS volátil en memoria del navegador. En el nativo se sustituyó por persistencia cliente-servidor transaccional inmediata con control de concurrencia optimista (`revision` y conflicto 409).
  2. *Extensión v26 intencional*: El validador del backend permite conectar `OUT de Splitter -> Hilo de Cable` en cajas de paso intermedias y mangas de derivación (en v25 estaba restringido únicamente a ODF Cara B). Esta extensión está documentada y validada en `backend/tests/vectores/test_reglas_vectores.py`.

---

## 9. Lo que no se pudo verificar

* **Ambientes de producción fuera de Windows**: Todas las pruebas automatizadas se han ejecutado en el entorno local del usuario (Windows 11, Python 3.14, Microsoft Edge / Chromium headless). No se han ejecutado pruebas sobre Linux/macOS.
* **Bases de datos cliente en producción**: Toda prueba se ejecuta estrictamente sobre réplicas en `data/` (`tachira_maps_paridad_test.db`), garantizando cero impacto en la base de datos real.
