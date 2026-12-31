/**
 * Tokens únicos de apilamiento (z-index) para ventanas y emergentes del motor React.
 *
 * Regla: los shells (`WindowShell`, `PanelShell`, `ModalShell`, `PopupShell`) y los
 * componentes de `components/ui` consumen estos tokens. Una pantalla nueva NO debe
 * escribir `z-[...]` numéricos: usa el shell con su valor por defecto o el token
 * correspondiente. Las ventanas congeladas de `lib/**` están inventariadas en
 * `backend/tests/unit/test_estandar_ventanas.py` y su deuda solo puede decrecer.
 */
export const Z_LAYER = {
  /** Controles flotantes del mapa (capas, basemap). */
  mapControls: 20,
  /** Menús desplegables internos de controles del mapa (ej. filtro de capas). */
  mapControlsPopover: 30,
  /** Menú contextual de controles del mapa (ej. acciones sobre elemento en capas). */
  mapControlsContextMenu: 40,
  /** Fondo del WindowShell. */
  windowBackdrop: 250000,
  /** WindowShell (ventana movible/minimizable). */
  window: 250001,
  /** PopupShell (menús y globos anclados al mapa). */
  popup: 255000,
  /** Popover estándar: SelectContent / DropdownMenuContent (Radix). */
  popover: 260000,
  /** DialogContent base de shadcn/ui. */
  dialogContent: 260001,
  /** Diálogos internos del Armario POP (PopDialogsIsland). */
  popDialogOverlay: 509999,
  popDialog: 510000,
  popDialogPopup: 530000,
  /** Overlay del ModalShell (Radix Dialog). */
  modalOverlay: 549999,
  /** ModalShell y PanelShell. */
  modal: 550000,
  /** Popovers/Selects por encima de un ModalShell o PanelShell. */
  popoverElevated: 560000,
  /** Ventana flotante de trazabilidad / OTDR. */
  trace: 560000,
  /** Overlay de submodales y confirmaciones. */
  submodalOverlay: 564999,
  /** Submodal (p. ej. historial del splitter) y confirmaciones globales. */
  submodal: 565000,
  confirmOverlay: 564999,
  confirm: 565000,
  /** Selects/desplegables abiertos dentro de una confirmación o submodal. */
  confirmPopover: 566000,
  /** Aviso de estado sin conexión (PwaOfflineBannerIsland). */
  offlineBanner: 270000,
  /** Pantalla de acceso. */
  auth: 900000,
  armarioPropsBackdrop: 2000000,
  armarioProps: 2000001,
  armarioPropsPopover: 2000010,
} as const

export type ZLayerName = keyof typeof Z_LAYER

/**
 * Las mismas capas como clases Tailwind estáticas (el escáner de Tailwind v4
 * necesita los literales completos). `zLayers.test.ts` valida que cada clase
 * coincide con su token numérico en `Z_LAYER`.
 */
export const Z_CLASS = {
  mapControls: "z-[20]",
  mapControlsPopover: "z-[30]",
  mapControlsContextMenu: "z-[40]",
  windowBackdrop: "z-[250000]",
  window: "z-[250001]",
  popup: "z-[255000]",
  popover: "z-[260000]",
  dialogContent: "z-[260001]",
  modalOverlay: "z-[549999]",
  modal: "z-[550000]",
  popoverElevated: "z-[560000]",
  trace: "z-[560000]",
  submodalOverlay: "z-[564999]",
  submodal: "z-[565000]",
  confirmOverlay: "z-[564999]",
  confirm: "z-[565000]",
  confirmPopover: "z-[566000]",
  offlineBanner: "z-[270000]",
  popDialogOverlay: "z-[509999]",
  popDialog: "z-[510000]",
  popDialogPopup: "z-[530000]",
  auth: "z-[900000]",
  armarioPropsBackdrop: "z-[2000000]",
  armarioProps: "z-[2000001]",
  armarioPropsPopover: "z-[2000010]",
} as const satisfies Record<string, `z-[${number}]`>
