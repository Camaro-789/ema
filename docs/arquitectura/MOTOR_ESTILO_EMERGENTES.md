# Motor de estilo para módulos emergentes

> **Fecha:** 2026-12-19
> **Estado:** todos los emergentes activos migrados al motor visual React:
> `WindowShell`, `PanelShell`, `ModalShell` y `PopupShell` comparten
> `ShellHeader`. Incluye propiedades de poste, popup y menú contextual del mapa,
> menús de trazado, OTDR, armario, splitter, extremos, popdialogs, proyecto y
> contraseña. Las rutas activas ya no construyen DOM con `innerHTML`.

## 1. Piezas compartidas

| Pieza | Archivo | Uso |
|---|---|---|
| Tokens y reset | `frontend/src/islands.css` | Colores `--oz-*`, reset encapsulado en `.shadcn-island`, bordes cuadrados. |
| Cabecera navy OZMap | `frontend/src/components/ui/shell-header.tsx` | `ShellHeader`: icono, eyebrow cian, título, subtítulo, badge, acciones y cierre. |
| Ventana completa | `frontend/src/components/ui/window-shell.tsx` | Ventanas movibles/minimizables/maximizables, footer con Guardar/Cerrar. Ya usaba 10 islas; ahora su cabecera es `ShellHeader`. |
| Panel lateral | `frontend/src/components/ui/panel-shell.tsx` | Paneles tipo inspector/propiedades: cabecera, sub-cabecera fija (tabs), cuerpo con scroll y footer fijo. |
| Modal / submodal | `frontend/src/components/ui/modal-shell.tsx` | Radix Dialog + `ShellHeader`: portal, Escape, foco, overlay y cierre estándar. |
| Popup / menú flotante | `frontend/src/components/ui/popup-shell.tsx` | Anclado a coordenadas con cabecera compacta, cierre por Escape/clic fuera y `anchor="bottom-center"` para globos del mapa. |
| Controles | `frontend/src/components/ui/*` | `Button`, `Input`, `Label`, `Badge`, `Tabs`, `Select`, `Checkbox`, `Textarea`, `Dialog`. |

`DialogContent` acepta `showCloseButton={false}` para que el botón de cierre lo pinte
`ShellHeader` y no queden dos cruces.

## 2. Cómo se usa

### Panel lateral

```tsx
<PanelShell
  open={open}
  onClose={onClose}
  eyebrow="Propiedades de Fibra"
  title={nombre || `Cable #${cableId}`}
  icon={<Cable className="w-4 h-4" />}
  subHeader={
    <div className="px-3 pt-2.5 bg-slate-100 border-b border-slate-200">
      <Tabs value={activeTab} onValueChange={...}>...</Tabs>
    </div>
  }
  footer={
    <>
      <Button variant="outline" size="sm" onClick={onClose}>Cancelar</Button>
      <Button size="sm" onClick={handleSave}>Guardar Cambios</Button>
    </>
  }
>
  {/* contenido */}
</PanelShell>
```

### Modal

```tsx
<ModalShell
  open={open}
  onClose={onClose}
  eyebrow="Catálogo de Plantillas"
  title={`Selecciona el tipo de ${catLabel}`}
  icon={<Layers className="w-3.5 h-3.5" />}
  widthClassName="w-[480px] max-w-[95vw]"
  footer={...}
  footerClassName="justify-between"
>
  {/* cuerpo del modal */}
</ModalShell>
```

### Reglas

- El panel/ventana no repite cabecera navy, icono, botón cerrar ni footer: usa el shell.
- Los controles nuevos usan `Select`, `Checkbox`, `Textarea`, `Input`, `Button` de
  `components/ui`; nada de `<select>` nativo nuevo.
- El `SelectContent` dentro de `PanelShell` debe llevar `className="z-[560000]"`
  (por encima del `z-[550000]` del panel).
- Los componentes de negocio no crean globals ni eventos por `document`:
  consumen `appController`, `appEvents` y los servicios de `frontend/src/lib/**`.

## 3. Muestra visual

Capturas de la primera migración en

- `01_propiedades_fibra.png`: panel lateral con cabecera, tabs, formulario y footer.
- `02_select_nivel.png`: Select Radix abierto por encima del panel.
- `03_ruta_fibra.png`: pestaña Ruta de fibra dentro del mismo shell.
- `04_type_picker.png`: modal con búsqueda, lista y footer.
- `05_window_shell.png`: ventana existente (Personalización) con la cabecera compartida.
- `06_poste_propiedades.jpg`: propiedades de poste en `WindowShell` (ElementPropertiesIsland).
- `07_popup_propiedades.jpg`: popup de propiedades de poste con `PopupShell`.
- `08_menu_contextual.jpg`: menú contextual del mapa con `PopupShell`.
- `09_armario_window.jpg`: Armario/POP en `WindowShell` con Select shadcn.
- `10_splitter_window.jpg` y `11_splitter_historial.jpg`: inspector y submodal de historial.
- `12_otdr_modal.jpg`: localizador OTDR en `ModalShell`.
- `13_otdr_flotante.jpg`: ventana flotante de OTDR activo con botón para desactivar/limpiar la marca.

Verificación automática:
`python backend/tests/e2e/herramientas/verificar_motor_estilo.py --url http://127.0.0.1:8072/`

## 4. Estado de migración

| Módulo emergente | Shell actual | Estado |
|---|---|---|
| `FiberInspectorIsland` | `PanelShell` | Migrado |
| `TypePickerIsland` | `ModalShell` | Migrado |
| `ElementPropertiesIsland` (poste/caja/etc.) | `WindowShell` | Conectado desde `showPropertiesModal` |
| `MapPropertiesPopupIsland` (popup clic izquierdo) | `PopupShell` | Migrado, anclado al mapa |
| `MapContextMenuIsland` (clic derecho) | `PopupShell` | Migrado y conectado vía `ejecutarAccionContextMenu` |
| `CablePosteMenuIsland` (menú al trazar cable) | `PopupShell` | Migrado |
| `OtdrModalIsland` / `OtdrResultPopupIsland` | `ModalShell` / ventana flotante fija z-560000 | Migrados; cerrar/desactivar limpia la marca roja |
| `ArmarioPropsIsland` | `WindowShell` | Migrado, con Select shadcn |
| `SplitterInspectorIsland` | `WindowShell` + `ModalShell` (3 submodales) | Migrado |
| `CableExtremosModalIsland` | `ModalShell` (2 modales) | Migrado |
| `TraceInspectorIsland` | `ShellHeader` compacto en tarjetas | Migrado |
| `PopDialogsIsland` | `ModalShell` + `PopupShell` | Migrado |
| `ProjectManagerIsland` (crear proyecto) | `ModalShell` + Select | Migrado |
| `AuthUserIsland` (cambiar contraseña) | `ModalShell` | Migrado |
| `WindowShell` (10 islas) | `WindowShell` + `ShellHeader` | Cabecera unificada |

Los motores congelados (`v25-nativo-engine.js`, `ftth-pop-papel.js`,
`ftth-luz-global.js`) no se reescriben; si un emergente suyo necesita el shell,
se expone desde una isla y se conecta por el puente existente. En
`ftth-mapa.js` quedan fallbacks legacy detrás de la detección de isla solo para
un entorno sin el bundle React; la ruta normal siempre usa las islas.

Verificación E2E completa:
`python backend/tests/e2e/herramientas/verificar_motor_estilo_completo.py --url http://127.0.0.1:8073/`
