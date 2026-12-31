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
