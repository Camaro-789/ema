# Estados de elementos según OZMap y brecha en FiberMap

> **Fecha:** 2026-12-19
> **Fuente consultada:** documentación pública de la API v2 de OZMap
> (`https://api.ozmap.com.br/` → `https://ozmap.stoplight.io/docs/ozmap`),
> esquemas `Box`, `GetBoxes`, `PostBoxes`, `PatchBoxID`, `GetPops`, `GetCables`,
> `SplitterData`, `OltData`, `GetDio`, `GetSwitches`, `FtthClient`, `GetPoles`,
> `Connection`, `SplitterPorts` y los tipos (`GetBoxTypes`, `GetPopTypes`,
> `GetCableTypes`). Consultado el 2026-12-19.

## 1. Qué estados usa OZMap por elemento

OZMap no usa un único `estado` de texto para todo. Usa banderas booleanas según
la familia del elemento:

| Elemento OZMap | Campos de estado | Estados que representa |
|---|---|---|
| **Caja / NAP / CTO (`Box`)** | `implanted`, `draft`, `certified` | Implantado, En proyecto (`draft`), Certificado (`implanted` + `certified`), No implantado (las tres en false) |
| **POP / Armario (`Pops`)** | `implanted`, `draft`, `certified` | Los mismos cuatro estados que una caja |
| **Cable** | `implanted` | Implantado / No implantado (el tipo define color y grosor `regular` vs `not_implanted`) |
| **Splitter** | `implanted` | Implantado / No implantado; los puertos OUT tienen además `blocked` (bloqueado) |
| **OLT** | `implanted` | Implantado / No implantado |
| **DIO / ODF** | `implanted` | Implantado / No implantado |
| **Switch** | `implanted` | Implantado / No implantado |
| **Cliente FTTH** | `implanted`, `certified`, `status` | Implantado, Certificado, y `status` 0 = OK / 1 = ERROR. El prospecto es otra entidad (`Prospect`) |
| **Poste (`Pole`)** | `usable`, `licensing.status` (0 desconocido, 1 en revisión, 2 licenciado) y `licensing.protocol` | No usa implantado/en proyecto/certificado; usa disponibilidad y licenciamiento |
| **Conexión** | `implanted` (default false) | Conexión implantada o no implantada |

Aclaraciones de la API:

- **“Posts” en la API de OZMap no son postes**: son publicaciones/notas sobre un
  elemento. El poste físico es **`Pole`**.
- Los booleanos `draft`/`certified` son independientes; la UI debe aplicar una
  precedencia y validar combinaciones. La propia API documenta:
  - `draft=true` → “In project”.
  - `certified=true` → “when the box is implanted and certified”.
  - `implanted=true` → “Implanted”.
  - El tipo de caja define colores separados: `config.base.color`,
    `config.regular.fillColor` (implantado), `config.not_implanted.fillColor`
    y `config.draft.fillColor`. El tipo POP usa `color.implanted`,
    `color.notImplanted` y `color.draft`.
- No existe un estado de red “Activo” para una NAP/caja. “Activo/Suspendido” es
  un estado de **servicio/cliente** en nuestro CRM, no el estado de implantación
  del elemento físico.

## 1.b Implementado en FiberMap (2026-12-19)

- **Dominio único:** `backend/app/domain/estados.py` normaliza y expone los
  estados OZMap (`implantado`, `en_proyecto`, `certificado`, `no_implantado`,
  `usable`/`no_usable`, licenciamiento de poste y estado de red del cliente).
  Mantiene sincronizados los alias legados (`estado_implantacion`,
  `certificada`, `draft`, `certified`).
- **Migración `0022_estados_ozmap`:** rellena las claves canónicas en
  `ftth_elementos.propiedades_instancia` y añade a `ftth_clientes` las columnas
  `implantado`, `certificado` y `estado_conexion`.
- **API:** `feature_from_elemento` añade `estado`, `estado_label`, banderas
  OZMap, `estado_color`, `grosor`, y calcula `color` según estado y colores de
  la plantilla. `crear_elemento`/`actualizar_elemento` normalizan cualquier
  payload (incluidos textos viejos como “En Proyecto” o “Implementado”).
  `/api/elementos/{id}/nodo` y `/api/contenedores/{id}/diagrama` devuelven el
  mismo estado. Los clientes exponen `estado_red`, `estado_red_label`,
  `implantado`, `certificado` y `estado_conexion`.
- **Mapa:** capa `ftth-estado-halo-layer` con el color del estado detrás de
  cajas, mangas, POP y nodos (excluye postes, que usan cuadrado propio con halo
  blanco y estado por color + sufijo; también excluye cables y ductos); las
  etiquetas añaden sufijo `EN PROYECTO`, `✓ CERTIFICADO`, `NO IMPLANTADO`,
  `NO USABLE`, `LIC. EN REVISIÓN` o `LICENCIADO`; los **cables** toman su
  **color propio** (`propiedades_instancia.color`) siempre que exista —también
  en `no_implantado`— y, si no lo tienen, el color del estado (`colorImp` /
  `colorNoImp`); su **estructura** (sólida o rayada) la define la propiedad
  `rayado` (`ftth-cables-layer` sólidos / `ftth-cables-rayado-layer` rayados),
  no el estado; el grosor sale de `grosorImp`/`grosorNoImp` (si la plantilla no
  define el del estado, usa el normal). Los clientes
  muestran borde verde si están certificados, gris si no implantados y un punto
  más transparente; el popup del cliente indica su estado de red.
- **UI:** `ElementPropertiesIsland` tiene el bloque **Estado de Red (OZMap)**
  según categoría (caja/POP, poste o binario) y badge real; Armario, Fibra y
  Splitter muestran su estado; `ClientesIsland` permite editar estado de red y
  conexión; `TiposCatalogIsland` permite configurar colores por estado
  (`colorImp`, `colorNoImp`, `colorProj`, y colores de poste).
- **Pruebas:** `backend/tests/unit/test_estados_ozmap.py` y E2E
  `backend/tests/e2e/herramientas/verificar_estados_ozmap.py`.
  Capturas: `docs/depuracion/motor_estilo/15_estados_mapa.jpg` y
  `16_estado_ui.jpg`.

Nota: los equipos internos de rack del motor congelado v25 conservan sus
etiquetas de UI legadas (`Implementado / En proyecto / Certificado`); el estado
de red del elemento contenedor (armario/POP, OLT, splitter, etc.) ya usa el
modelo canónico.

## 2. Qué hace hoy FiberMap

> Nota: las dos viñetas de capas de cables de esta sección describen el estado
> **anterior** a la implementación (auditoría inicial). Hoy la estructura del
> cable se decide por la propiedad `rayado` y su color propio manda; ver la
> sección anterior.


- `FtthElemento` guarda todo en `propiedades_instancia` (JSON libre), sin
  columnas tipadas de estado.
- `feature_from_elemento()` (`backend/app/api/ftth_elementos.py`) solo expone:
  - `implantado` (bool, derivado de `propiedades_instancia.implantado`);
  - `color` (un color personalizado o `colorImp`/`colorNoImp` de la plantilla).
- El motor del mapa solo usa ese booleano para **cables**:
  - `ftth-cables-layer`: sólido si `implantado !== false`;
  - `ftth-cables-no-imp-layer`: punteado si `implantado === false`.
- Cajas, POP/armario, postes, splitters, OLT, DIO y switches se pintan con el
  color de la plantilla sin distinguir estado.
- Hay estados dispersos e inconsistentes en la UI:
  - `ArmarioPropsIsland`: `estado_implantacion` (implantado, en_proyecto,
    no_implantado, certificado) + booleano `implantado`.
  - `ftth-pop-papel.js` (caja): `estado_implantacion` con textos
    “Implantado / En Proyecto / No Implantado” + checkbox `certificada`.
  - `v25-nativo-engine.js`: `estado` con “Implementado / En proyecto /
    Certificado” para equipos del rack (no es el nombre de OZMap).
  - `ElementPropertiesIsland`: “Estado del Servicio” Activo/Suspendido para
    cualquier elemento, y badge fijo “Activo”.
  - `MapContextMenuIsland` y el popup legacy: `instProps.estado || "Activo"`.
  - `/api/elementos/{id}/nodo` y `/api/contenedores/{id}/diagrama` devuelven
    `estado` por defecto `"Activo"`.

## 3. Qué falta para mostrarlos en el motor

### 3.1 Datos y backend

1. **Definir el modelo canónico** (recomendado alinear con OZMap):
   - Cajas y POP/armario: guardar `implanted`, `draft`, `certified` (o su
     equivalente en español documentado) y validar que no haya combinaciones
     inválidas. Migrar lo existente (`implantado`, `estado_implantacion`,
     `certificada`).
   - Cable, splitter, OLT, DIO, switch: `implantado` booleano canónico (ya
     existe para cables/splitters; falta unificarlo en el resto).
   - Poste: `usable` y `licensing_status`/`licensing_protocol`.
   - Cliente: separar estado de servicio CRM de `implanted`/`certified`/`status`
     de red (hoy `ftth_clientes.estado` es activo/prospecto/suspendido/retirado).
   - Conexiones/puertos: `implanted` en conexiones y `blocked` por puerto.
2. **Migración de datos** (nueva migración Alembic): normalizar valores viejos
   y rellenar banderas faltantes.
3. **API**:
   - Devolver en cada feature los campos de estado canónicos (no solo
     `implantado`).
   - Aceptar y validar esos campos en POST/PUT de elementos y dispositivos.
   - Calcular `color` según categoría y estado usando la configuración de la
     plantilla (`regular`, `not_implanted`, `draft`; POP análogo).
   - Incluir el estado en exportaciones, reportes, webhooks y filtros.
4. **Plantillas**: añadir a `ftth_tipos.propiedades` los colores/estilos por
   estado (implantado, no implantado, en proyecto) si se quiere paridad visual
   OZMap. Hoy solo hay `colorImp`/`colorNoImp` y se usan solo en el color del
   feature.

### 3.2 Motor visual / mapa

1. **Cajas/POP**: capa de símbolos con color y variante por estado
   (`implanted`, `draft`, `certified`) usando los colores del tipo; idealmente
   un badge/check para certificado y un borde/relleno distinto para no
   implantado. Hoy todos se ven iguales.
2. **Cables**: conservar sólido/punteado y aplicar color/grosor del tipo según
   `implanted`.
3. **Splitter/OLT/DIO/Switch**: variante visual para no implantado (gris/
   punteado/opacidad) con `implanted`.
4. **Postes**: indicador para `usable` y `licensing.status` (0/1/2) si se adopta
   el flujo de licenciamiento OZMap.
5. **Clientes**: definir si el color del mapa muestra el estado CRM actual o el
   estado de red (`implanted`/`certified`/`status`); no mezclarlos en un solo
   campo.
6. **Leyenda y filtros**: añadir filtros/leyenda de estado por capa para que el
   usuario entienda los colores.
7. **Inspectores**: selector por categoría con los estados correctos:
   - Caja/POP: Implantado / En proyecto / Certificado / No implantado.
   - Cable/Splitter/OLT/DIO/Switch: Implantado / No implantado.
   - Poste: usable + licenciamiento.
   - Cliente: estado de red separado del estado de servicio.
   - Quitar “Activo” por defecto en cajas/NAP y en el badge fijo de
     `ElementPropertiesIsland`.

### 3.3 Pruebas y compatibilidad

- Tests unitarios de serialización de estado y reglas de precedencia.
- Test de migración de datos legados (caja v7, armario, v25).
- E2E de mapa por estado (color/dash/badge en NAP, cable, POP, splitter/OLT).
- Compatibilidad con los motores congelados (`v25-nativo-engine.js`,
  `ftth-pop-papel.js`): no reescribirlos; adaptar el puente/guardado para que
  lean y escriban los campos canónicos.
