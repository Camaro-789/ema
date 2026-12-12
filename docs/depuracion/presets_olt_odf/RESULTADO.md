# Catálogo híbrido OLT / ODF / Cable / Splitter / Switch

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

### Cable

- La isla ya consume `PRESETS_CABLE` (drops 1–8 hilos, ASU/ADSS 6–288).
- Mapeo automático `total_hilos → fibras`; un drop fuerza `looses = 1` y el
  backend elimina `perfil` como corresponde a un cable sin buffer.
- Se guarda `preset_cable`.

### Splitter

- Presets `spl_1x2` … `spl_1x64` con clase `AF` y atenuación nominal.
- La isla lee `NOMINAL_SPLITTER` (misma tabla que el motor y el backend) y
  sugiere la pérdida al cambiar la división. Se guarda `preset_splitter`.

### Switch

- Presets `sw_8`, `sw_16`, `sw_24`, `sw_48` con puertos y modelo de ejemplo.
- Se guarda `preset_switch`.

### Corrección de consistencia

- La tabla local de la isla tenía `1x8 = 10.5 dB` mientras el backend usa
  `10.7 dB`. Se alineó con `ATENUACION_SPLITTER` y se añadió una prueba que
  compara ambas tablas para que no vuelvan a separarse.

### Backend

Sin cambios de motor: `_normalizar_odf` y `_normalizar_propiedades` ya calculaban
bandejas/total y `puertos_pon` modular. El formulario ahora envía esos campos.

## Verificación

```text
OLT C-Data 16G  → guardada con 16 PON y preset_olt
ZTE C600        → editor de slots visible, Total PON 32
OLT manual      → guardada con 16 PON, sin preset
ODF 144         → guardado con 144 puertos, 12×12, SC/APC, preset_odf
Cable ADSS 48   → 48 fibras / 4 looses, preset_cable
Cable drop 8    → 8 hilos / 1 loose, sin perfil, preset_cable
Splitter 1x16   → división 1x16, 13.7 dB, preset_splitter
Switch 24       → 24 puertos, preset_switch
```

Script: `backend/tests/e2e/herramientas/verificar_presets_olt_odf.py`

Capturas: `docs/depuracion/presets_olt_odf/`

## Gate

```text
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
→ 100% verde (incluye test_presets_catalogo con Cable/Splitter/Switch y ODF)
[OK] npm run build
[OK] smoke_motores.py
[OK] verificar_odf_bandejas.py
[OK] verificar_presets_olt_odf.py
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
10. Cable → ADSS 48 y Drop 8: fibras/looses correctos y sin perfil en el drop.
11. Splitter → 1x16: debe sugerir 13.7 dB; cambiar a 1x64 y ver 20.5 dB.
12. Switch → 24 puertos: guardar y reabrir conservando preset y puertos.

## Pendiente / siguiente

- Fase F: retirar el resto de CSS/JS legacy y `onclick` inline.
- Fase E: PostgreSQL/PostGIS, tenant en tablas hijas, API pública y backups.
- Fase D real: adaptadores de fabricante (requiere equipo/credenciales).
- Backlog: KMZ, capacidad de ductos, reservas de cable, tiles vectoriales.
