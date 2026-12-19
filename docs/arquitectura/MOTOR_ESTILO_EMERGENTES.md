# Motor de estilo para módulos emergentes

> **Fecha:** 2026-12-19
> **Estado:** disponible y usado en la primera muestra:
> `FiberInspectorIsland` (PanelShell) y `TypePickerIsland` (ModalShell).
> `WindowShell` ahora comparte la misma cabecera (`ShellHeader`).

## 1. Piezas compartidas

| Pieza | Archivo | Uso |
|---|---|---|
| Tokens y reset | `ui/src/islands.css` | Colores `--oz-*`, reset encapsulado en `.shadcn-island`, bordes cuadrados. |
| Cabecera navy OZMap | `ui/src/components/ui/shell-header.tsx` | `ShellHeader`: icono, eyebrow cian, título, subtítulo, badge, acciones y cierre. |
| Ventana completa | `ui/src/components/ui/window-shell.tsx` | Ventanas movibles/minimizables/maximizables, footer con Guardar/Cerrar. Ya usaba 10 islas; ahora su cabecera es `ShellHeader`. |
| Panel lateral | `ui/src/components/ui/panel-shell.tsx` | Paneles tipo inspector/propiedades: cabecera, sub-cabecera fija (tabs), cuerpo con scroll y footer fijo. |
| Modal / submodal | `ui/src/components/ui/modal-shell.tsx` | Radix Dialog + `ShellHeader`: portal, Escape, foco, overlay y cierre estándar. |
| Controles | `ui/src/components/ui/*` | `Button`, `Input`, `Label`, `Badge`, `Tabs`, `Select`, `Checkbox`, `Textarea`, `Dialog`. |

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
- Los componentes de negocio no cambian endpoints ni contratos globales
  (`ShadcnIslands`, `FTTHFibraInspector`, etc.).

## 3. Muestra visual

Capturas de la primera migración en
`docs/depuracion/motor_estilo/`:

- `01_propiedades_fibra.png`: panel lateral con cabecera, tabs, formulario y footer.
- `02_select_nivel.png`: Select Radix abierto por encima del panel.
- `03_ruta_fibra.png`: pestaña Ruta de fibra dentro del mismo shell.
- `04_type_picker.png`: modal con búsqueda, lista y footer.
- `05_window_shell.png`: ventana existente (Personalización) con la cabecera compartida.

Verificación automática:
`python backend/tests/e2e/herramientas/verificar_motor_estilo.py --url http://127.0.0.1:8072/`

## 4. Estado de migración

| Módulo emergente | Shell actual | Estado |
|---|---|---|
| `FiberInspectorIsland` | `PanelShell` | Migrado (muestra) |
| `TypePickerIsland` | `ModalShell` | Migrado (muestra) |
| `WindowShell` (10 islas) | `WindowShell` + `ShellHeader` | Cabecera unificada |
| `ArmarioPropsIsland` | ventana fija propia | Pendiente |
| `SplitterInspectorIsland` | panel + 3 submodales propios | Pendiente |
| `CableExtremosModalIsland` | 2 modales propios | Pendiente |
| `TraceInspectorIsland` | tarjeta flotante propia | Pendiente |
| `MapContextMenuIsland` | menú contextual propio | Pendiente |
| `PopDialogsIsland` | `Dialog` + menú flotante | Parcial (usar `ModalShell`) |

Los motores congelados (`v25-nativo-engine.js`, `ftth-pop-papel.js`,
`ftth-luz-global.js`) no se reescriben; si un emergente suyo necesita el shell,
se expone desde una isla y se conecta por el puente existente.
