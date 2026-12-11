# Consolidación CSS — Armario

> **Fecha:** 2026-12-11
> **Alcance:** propiedades del armario y CSS legacy asociado.

## Qué se retiró

| Archivo | Tamaño | Motivo |
|---|---:|---|
| `frontend/css/armario-props.css` | 13.4 KB | Solo estilaba el modal legacy `ftth-armario-props.js`. |
| `frontend/js/pop/ftth-armario-props.js` | 44 KB | El modal activo es la isla React `ArmarioPropsIsland`. |

También se quitaron sus dos etiquetas de `frontend/index.html`.

## Verificación

1. Se abrió el armario y sus propiedades **antes** del cambio:
   - La isla React abrió correctamente.
   - No apareció `#popPropArmarioOverlay` (legacy).
2. Se retiraron CSS/JS legacy.
3. Se repitió la prueba:
   - La isla React sigue abriendo.
   - Captura `despues/01_props_armario.png` **idéntica** a `antes/01_props_armario.png`.
4. Smoke de motores: armario, caja, manga, cable y diagrama en verde.

Scripts:

- `backend/tests/e2e/herramientas/verificar_armario_props.py`
- `backend/tests/e2e/herramientas/smoke_motores.py`

Evidencia:

- `docs/depuracion/armario_css/antes/01_props_armario.png`
- `docs/depuracion/armario_css/despues/01_props_armario.png`
- `docs/depuracion/armario_css/smoke/`

## Resultado

```text
CSS total: 309,532 → 296,090 bytes  (-13,442 bytes, -4.3%)
JS legacy retirado: 44 KB
Cambio visual: ninguno (capturas idénticas)
```

## Qué queda del armario

- `frontend/css/pop-diagrama.css` (~72 KB) es el CSS del motor nativo.
  Ya se carga **solo al abrir el armario** desde `v25-nativo.js`, así que no
  contamina el resto de pantallas.
- Antes de recortarlo hay que separar vistas (rack / panel dinámico / matriz)
  y validar cada una con smoke y captura. No se tocó en esta pasada.
- `pop-papel-dinamico.css` pertenece a caja/manga, no al armario.

## Criterio para la siguiente pasada

1. Abrir rack, panel dinámico y matriz.
2. Medir selectores usados por vista.
3. Separar CSS por vista o eliminar reglas muertas.
4. Repetir capturas y smoke.
