# Catálogo híbrido OLT / ODF (manual + presets)

> **Fecha:** 2026-12-11
> **Objetivo:** recuperar el flujo híbrido manual/automático en la isla de Tipos,
> sin tocar los motores de armario/caja/manga.

## Qué se implementó

### OLT

- Selector **“Modelo preconfigurado”** en el formulario de creación/edición.
- **Manual** (`Personalizado / Manual`) sigue disponible.
- Presets existentes: Huawei, ZTE, V-SOL, HSGQ y mini OLTs.
- Nuevos presets:
  - C-Data FD6000-4G / 8G / 16G (PON por puerto).
  - ZTE ZXA10 C600 modular (configurable).
- Detección de chasis:
  - **Compacto**: total de puertos PON.
  - **Modular**: editor de tarjetas/slots (tarjeta, PON por slot, potencia).
- El total PON se recalcula al editar slots y se guarda en `puertos_pon`.
- Se guarda `preset_olt` para trazabilidad.

### ODF

- Selector de preset con los modelos existentes:
  - 12, 24, 36, 48, 72, 96 y 144 puertos.
  - Variante 48 puertos × 8 por bandeja.
- Campos nuevos: **conector** (SC/APC, SC/UPC, LC/APC, LC/UPC) y **caras**.
- Total de puertos = bandejas × puertos por bandeja, calculado en vivo.
- Se guarda `preset_odf`.

### Backend

Sin cambios de motor: `_normalizar_odf` y `_normalizar_propiedades` ya calculaban
bandejas/total y `puertos_pon` modular. El formulario ahora envía esos campos.

## Verificación

```text
OLT C-Data 16G  → guardada con 16 PON y preset_olt
ZTE C600        → editor de slots visible, Total PON 32
OLT manual      → guardada con 16 PON, sin preset
ODF 144         → guardado con 144 puertos, 12×12, SC/APC, preset_odf
```

Script: `backend/tests/e2e/herramientas/verificar_presets_olt_odf.py`

Capturas: `docs/depuracion/presets_olt_odf/`

## Gate

```text
666 passed, 3 skipped, 2 deselected
[OK] npm run build
```

## Qué revisar

1. Tipos de Objetos → OLT → Nuevo OLT.
2. Probar C-Data FD6000-16G: debe llenar marca/modelo, 16 PON, 1U.
3. Probar ZTE C600: debe mostrar “Tarjetas / Slots” y Total PON 32.
4. Editar un slot (puertos) y ver que el Total PON cambia.
5. Guardar y volver a abrir: los slots deben conservarse.
6. Repetir con modo “Personalizado / Manual”.
7. Tipos de Objetos → ODF → ODF 144: 12 bandejas × 12, conector SC/APC.
8. Cambiar conector a SC/UPC y guardar.
9. Abrir un armario y verificar que las OLT/ODF creadas siguen funcionando.

## Pendiente / siguiente

- Extender el mismo patrón a Splitter, Switch y Cable en la isla.
- Mover los presets a un JSON compartido si se retira `ftth-tipos.js`.
- Validar contra manuales reales los modelos C-Data/C600 (los presets son editables).
