# Estándar de ventanas y emergentes

> **Fecha:** 2026-12-31
> **Alcance:** toda pantalla nueva y toda ventana existente que se modernice.
> **Guardia:** `backend/tests/unit/test_estandar_ventanas.py`.

## 1. Regla única

Ningún módulo nuevo construye ventanas, modales, menús ni popups con DOM directo.
Toda ventana o emergente se pide al **motor React** con uno de los cuatro shells:

| Necesidad | Shell | Comportamiento |
|---|---|---|
| Ventana movible / minimizable / maximizable | `WindowShell` | `role="dialog"`, `aria-modal`, foco atrapado, arrastre acotado al viewport, Escape coordinado |
| Inspector o propiedades laterales | `PanelShell` | Fijo a un lado, `role="dialog"`, Escape coordinado |
| Modal con fondo bloqueado | `ModalShell` | Radix Dialog: portal, foco, Escape y scroll-lock propios |
| Menú o globo anclado al mapa | `PopupShell` | Posición en pantalla, cierre por Escape/clic fuera, `role="dialog"` |

Complementos obligatorios:

- Confirmaciones y capturas: `useDialogs()` (`askConfirm`, `askPrompt`), nunca
  `window.confirm`, `window.prompt` ni un modal propio del motor.
- Controles: `Button`, `Input`, `Select`, `Checkbox`, `Textarea`, `Tabs`, `Badge`
  de `components/ui`.
- Cabecera: la pinta el shell (`ShellHeader`). No dupliques cabecera, botón de
  cerrar ni footer.

## 2. Apilamiento (z-index)

Los tokens viven en `frontend/src/lib/ui/zLayers.ts`:

- `Z_LAYER` — valores numéricos.
- `Z_CLASS` — las mismas capas como clases Tailwind estáticas para los props
  `zIndexClassName`, `contentClassName`, `overlayClassName`.

| Token | z | Uso |
|---|---|---|
| `mapControls` | 20 | Controles flotantes del mapa |
| `windowBackdrop` / `window` | 250000 / 250001 | `WindowShell` |
| `popup` | 255000 | `PopupShell` |
| `popover` / `dialogContent` | 260000 / 260001 | `SelectContent`, `DropdownMenuContent`, `DialogContent` |
| `modalOverlay` / `modal` | 549999 / 550000 | `ModalShell`, `PanelShell` |
| `popoverElevated` / `trace` | 560000 | Selects dentro de panel/modal, ventana flotante de trazabilidad |
| `submodalOverlay` / `submodal` | 564999 / 565000 | Submodales y confirmaciones globales |
| `auth` | 900000 | Pantalla de acceso |

Reglas:

- `components/ui/**` y `lib/ui/**` no escriben `z-[...]` numéricos: usan `Z_CLASS`.
- Una isla no inventa su propio z-index: usa el default del shell. Si necesita
  submodal, usa `Z_CLASS.submodal` / `Z_CLASS.submodalOverlay`.
- No se agregan valores nuevos sin actualizar `zLayers.ts`, su test y este cuadro.

## 3. Escape y foco

`frontend/src/lib/ui/shellStack.ts` mantiene la pila de capas (`WindowShell`,
`PanelShell`, `PopupShell`). Un único listener global atiende `Escape` y solo
cierra la capa superior; si hay un overlay de Radix abierto encima (ModalShell,
Select, DropdownMenu) o una capa con `closeOnEscape={false}`, no cierra nada.

- `WindowShell`: atrapa `Tab`/`Shift+Tab` dentro de la ventana, enfoca la ventana
  al abrir, devuelve el foco al cerrar y no permite arrastrarla fuera del viewport.
- `PanelShell`: no atrapa foco (`aria-modal="false"`), pero su Escape también pasa
  por la pila.
- `ModalShell`: no usa la pila; Radix gestiona foco y Escape. La pila lo detecta
  (`[role="dialog"][data-state="open"]:not([data-shell])`) para no cerrar de más.

## 4. Deuda congelada y cómo migrarla

Los motores de dominio aún fabrican sus propios emergentes con DOM directo. Están
inventariados en `MAX_VENTANAS_DOM_DIRECTO` y **solo pueden decrecer**:

- `lib/pop/**` — POP nativo v25: ventana, formularios complejos dentro de `#dynModal`
  (contenedor `DynModalIsland`; formularios de edición de equipos
  `EquipoEditModalIsland`, cable real `MapOltCableModalIsland`, propiedades de
  cable de la vista dinámica `DynViewCablePropsModalIsland`, gabinete
  `GabineteModalIsland`, nuevo cable de entrada `CableEntradaModalIsland` y
  mover equipo `MoveEquipmentModalIsland` ya React), matriz, pulso.
  Ya migrados al motor React: confirmaciones/selects (`dialogs.confirm`/`dialogs.select` vía
  `engineModals.ts`) y el localizador OTDR (`PopOtdrModalIsland` + puente `openPopOtdr`).
- `lib/diagrama/**` ya sin pickers DOM: el OTDR del diagrama (`DiagramaOtdrModalIsland` +
  puente `openDiagramaOtdr`), el picker de splitter/aparato (`DiagramaSplitterPickerIsland` +
  puente `openDiagramaSplitterPicker`) y el picker de cable (`DiagramaCablePickerIsland` +
  puente `openDiagramaCablePicker`) son islas React.
- `lib/popPapel/**` — Caja/Manga: `#oz-v7-main-win`.
  Ya migrados al shell React: el modal de información/OTDR (`mostrarModalInformacionV7` →
  `dialogs.content` → `ModalShell`), el diálogo de propiedades de la conexión/fusión
  (`ConexionFusionModalIsland` + puente `openConexionFusion`), el picker de splitter
  (`SplitterPickerModalIsland` + puente `openSplitterPicker`), el picker de cable
  (`CablePickerModalIsland` + puente `openCablePicker`), el picker de equipo
  (`EquipoPickerModalIsland` + puente `openEquipoPicker`) y el picker de switch
  (`SwitchPickerModalIsland` + puente `openSwitchPicker`), el modal de selección de
  vecinos (`VecinosModalIsland` + puente `openVecinosModal`), el modal de inicio/fin
  de fibra (`InicioFinFibraModalIsland` + puente `openInicioFinFibraModal`), el
  resumen de potencia (`ResumenPotenciaModalIsland` + puente
  `openResumenPotenciaModal`) y el modal de OTDR (`OtdrCajaModalIsland` + puente
  `openOtdrCajaModal`). Todos los cuerpos de información de Caja/Manga son ya React.
- `lib/trazabilidad/luzGlobal.ts` ya no pinta `#torchWin`: delega en
  `TraceInspectorIsland` (`openTrace`/`closeTrace` del puente UI).
- `lib/app/pwa.ts` ya no pinta DOM: el aviso sin conexión es la isla
  `PwaOfflineBannerIsland` (token `Z_CLASS.offlineBanner`); en `pwa.ts` solo
  queda el registro del service worker y la emisión por `appEvents`.

`dialogs.content({ eyebrow, title, content })` es el puente intermedio: el shell
(cabecera, foco, Escape, z-index) es React y el cuerpo es el nodo DOM que arma el
motor. Se usa solo mientras el contenido no esté migrado a JSX.

`components/informe/InformeWindow.tsx` ya delega en `WindowShell` (conserva su
API para `InformeModal` y `ModificarAtributoModal`; la barra de pestañas vive
dentro del cuerpo con estilos del sistema).

## 5. Dock vertical `MapToolsDockIsland`

Los módulos **Herramientas de red**, **Agregar objetos** y **Etiquetas** viven
fuera de `#sidebar-navy`, en el contenedor `#map-tools-dock-mount` dentro de
`#map-container` (`frontend/src/islands/MapToolsDockIsland.tsx`, estado puro en
`frontend/src/lib/map/mapToolsDock.ts`):

- Columna fija a la izquierda (`#map-tools-dock`, `left-[48px] top-[64px]`,
  `Z_CLASS.mapControls`) con 3 botones distanciados (`#btn-menu-herramientas`,
  `#object-dock-mount > #btn-menu-objetos`, `#btn-menu-etiquetas`) usando
  `IconWrench`, `IconAdd` e `IconEtiquetas` (`ICON_SIZES.md`).
- Un único panel lateral deslizante hacia la derecha sobre `PanelShell`
  (`side="left"`, `w-[250px]`, `left-[96px] top-[50px]`,
  `Z_CLASS.mapControlsPopover`, clase `.map-tools-dock-slide-in`), superpuesto
  sin empujar el mapa.
- **Cierre:** repetir clic en el botón activo, abrir otro módulo (sustituye el
  contenido), `Escape` (`useShellLayer`) o clic fuera (`pointerdown`).
- **Portales persistentes:** los hooks `useHerramientasRed` y `useObjectDock`
  se ejecutan en la raíz del dock y renderizan `ToolPopup` e `InformeModal`
  fuera de `PanelShell` para que las herramientas activas continúen al cerrar
  el panel deslizante.
- **Etiquetas (solo sesión):** el store en memoria
  `frontend/src/lib/labels/labelVisibility.ts` (`useLabelVisibility`) mantiene
  la visibilidad de los 13 tipos de "Agregar objetos" iniciando en `true`, sin
  `localStorage` ni persistencia en BD; se reinicia al recargar.

Migración por fases (un motor por entrega, con smoke del módulo):

1. Exponer un host React de ventanas (servicio imperativo en `lib/ui/**`) que
   renderice `ModalShell`/`WindowShell` y devuelva `Promise`.
2. POP: confirmaciones, selects, OTDR.
3. Caja/Manga y Diagrama: diálogos de información, pickers, OTDR.
4. Linterna y ventanas completas de cada motor.
5. Retirar el archivo del inventario y bajar el número en el test (trinquete).

No reescribas un motor congelado "de paso": si no toca su emergente, no lo toques.

## 5. Checklist para una ventana nueva

1. ¿Es ventana, panel, modal o popup? Elige el shell.
2. ¿Tiene `title`, `eyebrow`, `icon` y `onClose`? La cabecera la pinta el shell.
3. ¿Los datos y acciones viven en `lib/**` y el estado en `appController` o en el
   servicio correspondiente? La isla solo pinta.
4. ¿Confirmaciones con `useDialogs()`? ¿Controles de `components/ui`?
5. ¿Cero `z-[...]` propias, cero estilos inline de ventana, cero `innerHTML`?
6. ¿El shell tiene test de contrato o smoke E2E del módulo?
