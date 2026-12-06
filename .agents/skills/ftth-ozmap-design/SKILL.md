---
name: ftth-ozmap-design
description: >-
  Guía completa de ingeniería y diseño para sistemas de gestión e inventario de redes FTTH (estilo OZMap).
  Define la arquitectura de capas físicas y lógicas, cálculo de presupuesto óptico, matrices de fusión,
  modelado geoespacial (GIS) y diseño de interfaz moderna con shadcn/ui.
---

# Skill de Diseño e Ingeniería FTTH (Estándar OZMap & GIS Telecom)

Esta skill proporciona las especificaciones técnicas, normas de ingeniería óptica y lineamientos arquitectónicos para construir y escalar software de documentación y diseño de redes FTTH (Fiber to the Home), equiparable a estándares industriales como **OZMap**, **SmartFTTH** y normativas internacionales (**ITU-T**, **TIA/EIA**, **IEC**).

---

## 1. Modelo de Jerarquía de Red FTTH (Físico vs Lógico)

Una red FTTH escalable desacopla estrictamente la **infraestructura civil/física** de la **red de transporte óptico/lógica**.

```
[INFRAESTRUCTURA FÍSICA]
  Sitio Central / POP / Central Office
    └── Rack / Armario
          ├── ODF / Bastidor de distribución
          └── OLT (Optical Line Terminal)
  Ruta de Planta Externa
    ├── Postes / Cámaras subterráneas (Manholes) / Ductos
    └── Cajas de Empalme (Mufas/FOSC) y Cajas de Terminación (NAP / CTO)

[CAPA LÓGICA DE FIBRA]
  Cable de Fibra Óptica (Troncal / Distribución / Drop)
    └── Tubo Holgado (Loose Tube / Buffer) [Código Color TIA-598]
          └── Hilo de Fibra Óptica (Core) [G.652.D / G.657.A]
                ├── Extremo A (Conector / Fusión / Libre)
                └── Extremo B (Conector / Fusión / Libre)

[ELEMENTOS DE CONECTIVIDAD INTERNA]
  ├── Fusiones por Fusión Térmica (Splice)
  ├── Acopladores / Pasamuros (Adapters SC-APC / SC-UPC)
  ├── Patch Cords / Jumpers ópticos
  └── Splitters Ópticos (PLC / FBT):
        ├── Splitters Balanceados (1:2, 1:4, 1:8, 1:16, 1:32, 1:64)
        └── Splitters Desbalanceados (1:2 con ratios 5/95, 10/90, 15/85, 20/80...)
```

---

## 2. Código de Colores de Fibra y Tubos (TIA/EIA-598-C)

La asignación de hilos y tubos debe respetar rigurosamente la secuencia estándar de 12 colores:

| Posición | Nombre | Código Hex | Referencia Visual |
|:---:|:---:|:---:|:---:|
| 1 | Azul (Blue) | `#1E90FF` | 🔵 |
| 2 | Naranja (Orange) | `#FF8C00` | 🟠 |
| 3 | Verde (Green) | `#22C55E` | 🟢 |
| 4 | Marrón (Brown) | `#8B4513` | 🟤 |
| 5 | Gris / Pizarra (Slate) | `#708090` | ⚪ |
| 6 | Blanco (White) | `#F8FAFC` | ⚪ |
| 7 | Rojo (Red) | `#EF4444` | 🔴 |
| 8 | Negro (Black) | `#111827` | ⚫ |
| 9 | Amarillo (Yellow) | `#EAB308` | 🟡 |
| 10 | Violeta (Violet) | `#A855F7` | 🟣 |
| 11 | Rosa (Rose) | `#EC4899` | 🌸 |
| 12 | Aguamarina (Aqua) | `#06B6D4` | 🔷 |

*Para cables de más de 12 fibras, se repite el código aplicando franjas trazadoras (stripes) o agrupando en tubos de 12.*

---

## 3. Presupuesto Óptico y Cálculo de Atenuación (Link Budget)

El motor de cálculo y trazabilidad (linterna óptica) debe proyectar la pérdida en dB según la fórmula:

$$\text{Pérdida Total (dB)} = (L \times \alpha) + (N_f \times A_f) + (N_c \times A_c) + \sum A_{\text{splitter}} + M_s$$

Donde:
- $L$: Longitud del cable en kilómetros.
- $\alpha$: Atenuación por km del cable según longitud de onda:
  - **1310 nm (Upstream GPON):** $\sim 0.35\text{ dB/km}$
  - **1490 nm (Downstream GPON):** $\sim 0.25\text{ dB/km}$
  - **1550 nm (Video RF / XGS-PON):** $\sim 0.22\text{ dB/km}$
- $N_f, A_f$: Número de fusiones y atenuación por fusión (típicamente $0.05\text{ dB}$).
- $N_c, A_c$: Número de conectores/acopladores y su pérdida (típicamente $0.3\text{ dB}$ a $0.5\text{ dB}$).
- $A_{\text{splitter}}$: Pérdida de inserción teórica + exceso:
  - **1:2** $\approx 3.7\text{ dB}$
  - **1:4** $\approx 7.2\text{ dB}$
  - **1:8** $\approx 10.5\text{ dB}$
  - **1:16** $\approx 13.8\text{ dB}$
  - **1:32** $\approx 17.1\text{ dB}$
  - **1:64** $\approx 20.5\text{ dB}$
- $M_s$: Margen de seguridad ($\sim 2 - 3\text{ dB}$).

**Rangos Operativos GPON (Clase B+ y C+):**
- **OLT TX (C+):** $+3\text{ dBm}$ a $+7\text{ dBm}$
- **Sensibilidad ONU RX:** $-8\text{ dBm}$ (saturación) hasta $-28\text{ dBm}$ (sensibilidad mínima).
- **Rango Óptimo en Caja de Abonado (NAP):** $-17\text{ dBm}$ a $-23\text{ dBm}$.

---

## 4. Principios de Diseño UI/UX inspirados en OZMap con shadcn/ui

Para erradicar el código imperativo ("a pata") y lograr una plataforma robusta y mantenible:

1. **Arquitectura de Interfaz por Paneles Desacoplados:**
   - **Canvas GIS Central:** MapLibre GL gestionando capas vectoriales (postes, cajas, cables troncales, distribución, drops, polígonos de clientes).
   - **Barra Superior (Topbar):** Selector de proyectos, buscador global (elementos, coordenadas, clientes), herramientas de dibujo, switch de linterna de trazabilidad, estado de conexión.
   - **Sidebar / Drawer (shadcn `Sheet` / `ResizablePanel`):** Árbol de carpetas y capas, catálogo de tipos, filtros visuales por nivel de señal y ocupación de puertos.
   - **Inspector de Elementos (shadcn `Dialog` o `Sheet` lateral):** Ficha técnica con propiedades físicas, fotos de instalación, puertos ocupados/libres, cables entrantes/salientes.
   - **Diagrama Interno de Caja / Armario (Inside-Box Schematics):**
     - Vista esquemática modular e interactiva (Bandejas de fusión, chasis de splitters, adaptadores de abonado).
     - Conexiones Drag-and-drop o punto a punto reactivas (sin manipular cadenas HTML en crudo).

2. **Sistema de Componentes Base (shadcn/ui):**
   - `@radix-ui/react-dialog` -> Modales de propiedades, fusiones y configuración.
   - `@radix-ui/react-dropdown-menu` -> Menús contextuales sobre postes, cables y cajas.
   - `@radix-ui/react-tooltip` -> Información rápida de hilos, splitters y atenuación al posar el cursor.
   - `@radix-ui/react-tabs` -> Pestañas dentro de cajas (General, Entradas/Salidas, Bandeja de Fusión, Clientes).
   - `react-hook-form` + `zod` -> Formularios validados para crear postes, cables, splitters y proyectos.
   - `lucide-react` -> Iconografía consistente de telecomunicaciones y herramientas.

---

## 5. Protocolo de Ejecución por Fases (Anti-Regresión)

Cada cambio debe respetar el principio de **desarrollo incremental no destructivo**:
1. **La base de datos y la API existente son la fuente de verdad (Single Source of Truth).**
2. **Cero regresión:** Ningún router activo de backend se elimina hasta que el frontend moderno consuma y verifique la funcionalidad completa con pruebas automatizadas.
3. **Desarrollo en paralelo controlado:** Crear la interfaz moderna con Vite + React + TypeScript + shadcn/ui conectada a la API backend. Una vez completada y auditada cada fase, se migra el punto de entrada principal.
