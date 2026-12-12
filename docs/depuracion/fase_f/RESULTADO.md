# Fase F — Host sin `onclick` inline

> **Fecha:** 2026-12-11
> **Objetivo:** quitar los manejadores `onclick` del HTML legacy y dejar una
> única capa de delegación, sin tocar los motores ni la lógica de negocio.

## Qué se implementó

- Nuevo `frontend/js/ui-acciones.js`: un solo listener de clic que resuelve
  `data-action`, `data-cat` y `data-etiqueta-id`.
- `frontend/index.html` ya no tiene ningún atributo `onclick`:
  - barra lateral: Dashboard, Clientes, Reportes, Personalización, Carpetas;
  - panel técnico: abrir/cerrar, modo ilimitado, las 13 categorías y Guardar;
  - ventana de Tipos: refrescar, crear, maximizar, ocultar y guardar;
  - modal Dashboard: cerrar;
  - tabla de etiquetas: eliminar (antes se generaba con `onclick` en un template).
- Los contratos globales se conservan (`window.FTTHTipos`, `FTTHMapa`,
  `FTTHCarpetas`, `ShadcnIslands`, `FTTHPersonalizacion`); no se duplica lógica.

## Verificación

Script nuevo:

```text
backend/tests/e2e/herramientas/verificar_host_sin_onclick.py
```

Resultado en vivo:

```text
onclick en DOM: 0
Panel de objetos: min True → False
Categoría delegada: poste
Ilimitado activo: False → True
OK: delegación del host verificada.
```

Captura: `docs/depuracion/fase_f/01_delegacion_host.png`

Guardias unitarias: `backend/tests/unit/test_host_sin_onclick.py`
(estático: no queda `onclick=` y existen las acciones/contratos).

## Gate

```text
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
→ exit 0
npm run build → OK
smoke_motores.py → OK
verificar_presets_olt_odf.py → OK
verificar_odf_bandejas.py → OK
```

## Pendiente de la Fase F

1. Auditar y retirar CSS/JS muerto restante (por módulo, con capturas y smoke).
2. Migrar el resto del `<script>` inline del host a módulos/islas.
3. Documentar la arquitectura final en `docs/arquitectura/`.
