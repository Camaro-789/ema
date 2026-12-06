---
name: maplibre-optimistic-features
description: >-
  Reglas para pintar elementos provisionales (aún no guardados) en MapLibre sin
  etiquetas basura como "tmp-xxxx": propiedades mínimas y expresiones seguras.
---

# Skill: Features optimistas en MapLibre

## Propiedades mínimas de un feature provisional
`id` (temporal), `numero` (siguiente correlativo de su categoría), `categoria`, `tipo_id`,
`tipo_nombre`, `color`, `pendiente: true`.

## Expresiones de texto
- Nunca `coalesce(numero, id)` en `text-field`: el `id` temporal se vería en el mapa.
- Usar `['case', ['has','numero'], [...con numero...], [...sin numero...]]`.
- Siempre dar un valor de respaldo para `tipo_nombre` (`categoria`).

## Ciclo de vida
1. Clic → feature provisional con `numero` calculado en memoria.
2. Guardar → el backend asigna el `numero` real y el feature se reemplaza (`_replaceFeature`).
3. Fallo → se descarta (`_quitarFeature`).

## Pruebas
- Colocar varios postes sin guardar: las etiquetas muestran `Poste #N` consecutivos.
- Ninguna etiqueta contiene `tmp-`.
