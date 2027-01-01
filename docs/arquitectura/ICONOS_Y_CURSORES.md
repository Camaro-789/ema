# Estándar de iconos y cursores contextuales

> **Fecha:** 2026-12-31
> **Alcance:** toda la UI React (`frontend/src/islands/`, `frontend/src/components/`), motores TypeScript (`frontend/src/lib/`) y hojas CSS (`frontend/public/css/`).
> **Guardias:** `backend/tests/unit/test_estandar_iconos.py`, `frontend/src/lib/ui/ftthIconSpecs.test.ts`, `frontend/src/lib/ui/cursors.test.ts`.

---

## 1. Librería base y registro único de iconos

Todo icono de interfaz proviene de **`frontend/src/lib/ui/icons.ts`**:

- **Base general:** `lucide-react` (`^1.77.0`), reexportada con nombres semánticos (`IconSave`, `IconDelete`, `IconCable`, `IconEdit`, `IconSearch`, etc.). Ningún otro archivo de `frontend/src/` puede importar `lucide-react` directamente.
- **Iconos propios de dominio FTTH:** definidos como especificaciones vectoriales puras en `frontend/src/lib/ui/ftthIconSpecs.ts` y renderizados en React por `frontend/src/components/ui/ftth-icons.tsx` (`IconSplitter`, `IconOlt`, `IconOdf`, `IconOtdr`, `IconOtdrLeft`, `IconOtdrRight`, `IconEmpalme`, `IconSangrado`, `IconCajaNap`, `IconManga`, `IconArmario`, `IconPoste`, `IconDucto`, `IconCableFtth`, `IconSwitch`, `IconReserva`, `IconLuminaria`, `IconClienteFtth`, `IconLinterna`, `IconLinternaIzq`, `IconLinternaDer`, `IconFiltro`, `IconEtiquetas`, `FtthElementIcon`).
- **Iconos compuestos de habladores (módulo Etiquetas):** `IconEtiquetas` (icono del módulo) y los 13 compuestos hablador + mini elemento (`hablador-poste`, `hablador-cajanap`, `hablador-manga`, `hablador-ducto`, `hablador-splitter`, `hablador-switches`, `hablador-odf`, `hablador-fusion`, `hablador-luminaria`, `hablador-armario`, `hablador-olt`, `hablador-cables`, `hablador-cliente`) exportados como `IconHablador*` y el selector `<HabladorElementIcon tipo={...} />` (`normalizeHabladorIconId`). Todos usan `viewBox="0 0 24 24"` y `currentColor` en tamaños `16`/`20`/`24`.
- **Motores DOM imperativos (`lib/pop`, `lib/popPapel`, `lib/diagrama`, `lib/catalogo`):** usan `createUiIcon(id, options)` de `lib/ui/icons.ts`, que construye nodos SVG seguros con `document.createElementNS` sin HTML manual ni cadenas `<svg>`.

### Reglas de estilo y prohibiciones

- **Tamaños consistentes:** `ICON_SIZES.sm` (`16`), `ICON_SIZES.md` (`20`), `ICON_SIZES.lg` (`24`). Por defecto `16`.
- **Color heredado:** siempre `stroke="currentColor"` y `fill="none"` (o `fill="currentColor"` en nodos puntuales del trazado); prohibido acoplar colores fijos dentro del registro.
- **Prohibido:**
  - Etiquetas `<svg>` sueltas fuera de `frontend/src/components/ui/ftth-icons.tsx`.
  - Importar `lucide-react` fuera de `frontend/src/lib/ui/icons.ts`.
  - Clases Font Awesome (`fa-*`).
  - Emojis o símbolos Unicode usados como iconos en botones, etiquetas, encabezados o avisos (`🔌`, `🎯`, `⚙️`, `✎`, `✂`, `▲`, `▼`, `✓`, `⚠️`, `💡`, `📍`, `💾`).

---

## 2. Cómo agregar un icono nuevo

### Caso A: existe en `lucide-react`

1. Reexpórtalo en `frontend/src/lib/ui/icons.ts` con prefijo semántico `Icon*`:

```ts
export { Bookmark as IconBookmark } from 'lucide-react'
```

2. Úsalo en cualquier isla o componente:

```tsx
import { ICON_SIZES, IconSave, IconSplitter } from "@/lib/ui/icons"

<Button size="sm">
  <IconSave size={ICON_SIZES.sm} />
  <span>Guardar</span>
</Button>
<IconSplitter size={ICON_SIZES.md} className="text-sky-700" />
```

### Caso B: icono propio de ingeniería FTTH (no existe en Lucide)

1. Agrega su `FtthIconId` y primitivas (`viewBox: '0 0 24 24'`, `currentColor`) en `frontend/src/lib/ui/ftthIconSpecs.ts`.
2. Exporta el componente React en `frontend/src/components/ui/ftth-icons.tsx`:

```tsx
export const IconMiEquipo = (p: FtthIconProps) => <FtthSvgIcon id="mi-equipo" {...p} />
```

3. Reexpórtalo en `frontend/src/lib/ui/icons.ts`.
4. Si un motor DOM imperativo lo necesita, invoca `createUiIcon('mi-equipo', { size: ICON_SIZES.sm })`.
5. Verifica con `npm.cmd --prefix frontend run test` (`ftthIconSpecs.test.ts` valida `viewBox`, primitivas y `currentColor`).

---

## 3. Cursores contextuales (`lib/ui/cursors.ts`)

Todo cursor personalizado o contextual de herramienta pasa por **`frontend/src/lib/ui/cursors.ts`**.
Está **prohibido** escribir `cursor: url(...)` directamente en CSS o en otros módulos TS/TSX.

### Especificación de activos

- **Ubicación:** `frontend/public/cursors/<nombre>.svg` (servido por FastAPI en `/cursors/<nombre>.svg`).
- **Tamaño estándar:** `24×24` (`width="24" height="24" viewBox="0 0 24 24"`), con halo blanco y trazo oscuro/acento para contraste sobre mapas, lienzos claros y cabeceras oscuras.
- **Hotspot explícito:** `[hx, hy]` en rango `0..23` coincidiendo con la punta o centro activo del símbolo.
- **Fallback nativo obligatorio:** `crosshair`, `pointer`, `move` o `not-allowed` por si el navegador bloquea o no carga el SVG.

### Cursores registrados

| Constante | Clave (`CursorHerramienta`) | Archivo | Hotspot | Fallback | Uso principal |
|---|---|---|---|---|---|
| `CursorConectar` | `'conectar'` | `conectar.svg` | `4 4` | `crosshair` | Trazado de enlace / selección de 2.º puerto |
| `CursorEmpalmar` | `'empalmar'` | `empalmar.svg` | `12 12` | `crosshair` | Fusión de fibras / herramienta Fusión |
| `CursorDividir` | `'dividir'` | `dividir.svg` | `6 6` | `crosshair` | Cortar conexión / dividir elemento |
| `CursorMover` | `'mover'` | `mover.svg` | `12 12` | `move` | Arrastrar equipos o nodos en el lienzo |
| `CursorSangrar` | `'sangrar'` | `sangrar.svg` | `6 6` | `crosshair` | Sangrado de cable en paso |
| `CursorSeleccionar` | `'seleccionar'` | `seleccionar.svg` | `4 3` | `pointer` | Herramienta Seleccionar en papel dinámico |
| `CursorProhibido` | `'prohibido'` | `prohibido.svg` | `12 12` | `not-allowed` | Destino óptico incompatible o puerto ocupado |
| `CursorEliminar` | `'eliminar'` | `eliminar.svg` | `12 12` | `not-allowed` | Modo eliminar elemento |
| `CursorLinternaIzq` | `'linternaIzq'` | `linterna-izq.svg` | `3 12` | `crosshair` | Linterna hacia origen (izquierda) |
| `CursorLinternaDer` | `'linternaDer'` | `linterna-der.svg` | `21 12` | `crosshair` | Linterna hacia clientes (derecha) |

### Cómo usar en TS y CSS

```ts
import { applyCursor, getCursor, syncCursorCssVars } from '@/lib/ui/cursors'

// Aplicación directa sobre contenedor mientras la herramienta está activa:
applyCursor(viewportEl, 'empalmar')
// Restaurar al salir:
applyCursor(viewportEl, null)

// Para reglas CSS con descendientes (p. ej. .torching-left / body.linking):
syncCursorCssVars(modalRoot)
```

En CSS se referencia la variable generada por `syncCursorCssVars` (sin `url(...)` literal):

```css
body.linking, body.linking * {
  cursor: var(--ftth-cursor-conectar, crosshair) !important;
}
body.linking .dport.dim, body.linking .dport.dim * {
  cursor: var(--ftth-cursor-prohibido, not-allowed) !important;
}
```

### Cómo agregar un cursor nuevo

1. Crea `frontend/public/cursors/<herramienta>.svg` con `width="24" height="24" viewBox="0 0 24 24"`.
2. Añade el identificador a `CursorHerramienta`, crea `Cursor<Nombre> = buildCursorSpec(...)`, regístralo en `CURSORS` y `CURSOR_CSS_VARS` dentro de `frontend/src/lib/ui/cursors.ts`.
3. Si corresponde a una herramienta con `data-tool`, mapea su alias en `TOOL_TO_CURSOR` (`resolveDiagramToolCursor`).
4. Agrega la verificación de la nueva constante en `frontend/src/lib/ui/cursors.test.ts` (el test verifica automáticamente la existencia del SVG y sus dimensiones `24×24`).

---

## 4. Prueba manual de cursores contextuales (diagrama / caja / POP)

1. **Papel dinámico (Caja NAP / Manga):**
   - Activar **Seleccionar** → el lienzo muestra `seleccionar.svg`; desactivar o cerrar restaura el cursor por defecto.
   - Activar **Cortar** → el lienzo muestra `dividir.svg`; al pasar sobre cables/puertos mantiene el cursor de corte.
   - Activar **Fusión** → el lienzo muestra `empalmar.svg`.
   - Activar **Eliminar** → el lienzo muestra `eliminar.svg`.
   - Hacer clic en un primer puerto/hilo → el lienzo cambia a `conectar.svg`; al pasar el puntero sobre el mismo puerto o un puerto ocupado muestra `prohibido.svg`; al completar o cancelar se restaura el cursor de la herramienta previa.
   - Arrastrar un cable o dispositivo → mientras dura el arrastre muestra `mover.svg` y lo restaura al soltar (`pointerup` / `pointercancel`).
   - Activar **Linterna izquierda / derecha** → muestra `linterna-izq.svg` / `linterna-der.svg`; al apagar la linterna vuelve al cursor normal.
2. **Diagrama lógico:**
   - Arrastrar un hilo desde su punto terminal hacia un puerto/hilo → el cuerpo muestra `empalmar.svg` hasta soltar.
   - Activar modo cortar líneas → muestra `dividir.svg`.
   - Arrastrar un dispositivo en el área libre → muestra `mover.svg` durante el arrastre.
   - Activar modo eliminar → el viewport muestra `eliminar.svg`; salir restaura el cursor por defecto.
3. **Armario POP (`#dynModal`):**
   - Enlazar desde un `.dport` → el cursor cambia a `conectar.svg`; los puertos incompatibles (`.dport.dim`) muestran `prohibido.svg`; al soltar o pulsar `Escape` se restaura.
   - Activar modo cortar → `#dynWorld` muestra `dividir.svg`.
   - Arrastrar una tarjeta `.dnode` → muestra `mover.svg` durante el arrastre y restaura al soltar.
   - Activar linterna izquierda/derecha → muestra `linterna-izq.svg` / `linterna-der.svg`.
