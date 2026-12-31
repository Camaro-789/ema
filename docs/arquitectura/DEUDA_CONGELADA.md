# Deuda congelada (NO tocar sin pedido explícito)

Estado: sin deuda congelada de ventanas/modales. Todos los bloques de ventanas y modales
inventariados están migrados al estándar React (`WindowShell`, `PanelShell`,
`ModalShell`, `PopupShell` y sus islas). Cualquier nueva ventana o modal debe
seguir el mismo estándar.

## Bloques congelados por riesgo/beneficio
- **`#topbar` fragmentado en `frontend/index.html`** (`#project-manager-mount`, `#coordinate-search-mount`, `#auth-user-mount`): queda congelado por riesgo/beneficio; sus popovers (`Select` y `DropdownMenu` de Radix `shadcn/ui`) ya resuelven posicionamiento, foco y accesibilidad, y `HerramientasRedIsland.tsx` depende de `[role="combobox"]` en `#project-manager-mount`.
- **Menú contextual compacto de `LayersIsland.tsx`**: se mantiene `<div>` propio con `Z_CLASS.mapControlsContextMenu` y coordenadas `clientX`/`clientY` acotadas al viewport (no aplica `PopupShell`).
- **Posicionamiento `panelTop` por medición DOM + `classList.toggle("layers-panel-open")` en `LayersIsland.tsx`** (junto con `html.layers-panel-open #map-basemap-mount` en `frontend/public/css/style.css`): se mantienen por bajo beneficio frente al riesgo de regresión de layout.
- **`ReportesIsland.tsx`**: `document.write` se usa en ventana externa de impresión (`window.open` + `print`); no es DOM de la SPA, se mantiene como técnica válida.
- **`OtdrResultPopupIsland.tsx`**: `<a download>` temporal + `URL.revokeObjectURL` es estándar para exportar KML/GeoJSON; no es deuda.
- **`InformeGrid.tsx`**: `z-[1]` es sticky header interno de tabla; no se migra a `zLayers`.
- **`TraceInspectorIsland.tsx` y `AuthIsland.tsx`**: congeladas como excepciones sin shell (`TraceInspectorIsland` como HUD flotante anclado con `ShellHeader` + `Z_CLASS.trace`; `AuthIsland` como pantalla completa de acceso con `Z_CLASS.auth`; ambas React puro sin DOM directo).

> Auditoría y limpieza completadas. Sin deuda activa. Congelados por riesgo/beneficio: `#topbar` fragmentado, menú contextual y posicionamiento/clase `layers-panel-open` de `LayersIsland`, y excepciones sin shell `TraceInspectorIsland` y `AuthIsland`. Técnicas válidas documentadas: `ReportesIsland` (impresión externa), `<a download>` (export), sticky header `z-1`.

## Auditoría backend FTTH
- **Grupos 1–4 cerrados:**
  - **Grupo 1 (Cálculo óptico y métricas):** orden GeoJSON `[lon, lat]` en `calculos.py` (`d9bd302`), prioridad de instancia y respeto de `atenuacion=0.0` (`bee9076`), puerto `THRU`/`TAP` por etiqueta en `perdida_splitter` (`1ebfb57`), log `WARNING` ante geometría inválida en `_calcular_perdida_cable_real` (`d80e9d5`), e inclusión de `reserva_A_m`/`reserva_B_m` en `metricas.py` (`83c82ec`).
  - **Grupo 2 (Seguridad multi-tenant):** aislamiento por `tenant_id` (`404` cruzado) vía `Depends` sin alterar firmas de llamadores internos en `ftth_validacion.py` (`4648340`), `nodo_dto.py` (`50b550b`), `bandejas_dispositivos.py` (`8fe727e`), `cables_hilos.py` (`2196e21`), `division_cables.py` (`9f96f47`), `empalmes_trazas.py` (`692a322`), `mutaciones_nodo.py` (`44ed14d`) y `trazas_opticas.py` (`e4dc359`).
  - **Grupo 3 (Integridad de borrado):** `SET NULL` + liberación de historial en `ftth_cliente_puertos` y `ftth_eventos_otdr` al borrar elementos/puertos (`5c9dba0`) y corrección de tabla `carpeta_elementos` → `ftth_carpeta_elementos` (`8c2dd38`).
  - **Grupo 4 (Etiquetas y parseo/WKT):** prefijo único en `formato_splitter_label` (`d216f39`) y logueo `WARNING` sin abortar lotes en `formats.py` (`29207a4`).
- **Hallazgos preexistentes A/B/C corregidos:**
  - **Hallazgo A (`864748a`):** reordenamiento de `PUT /elementos/{elem_id}/empalmes/fusiones` antes de `/{empalme_id}` en `empalmes_trazas.py` (evita `422`).
  - **Hallazgo B (`5b6eb7e`):** corrección de `cable.nombre` en `traza_fibra` (`trazas_opticas.py`) usando `_nombre_elemento(cable, tipo_cable)`.
  - **Hallazgo C (`29740d0`):** validación de pertenencia al `proyecto_id` del nodo (`404`) para `fibra_a_id`, `fibra_b_id`, `puerto_origen_id` y `puerto_id` en `crear_empalme_manual`.
- **Zonas sanas confirmadas:** `middleware_contexto.py`, `database.py`, tablas ITU-T G.671 (`calculos.py`).
- **Nota SQLite:** `PRAGMA foreign_keys=OFF` (`0`) en `database.py`; activarlo queda como meta tras auditar orden de bajas y sanear huérfanos heredados en bases existentes.
