# Fase 0 — Línea base

**Fecha:** 2026-12-06  
**Rama de respaldo:** `respaldo-antes-fases`  
**Rama de trabajo:** `fase-0-base`

## Estado de partida

- 116 archivos respaldados (incluye `ui/` y cambios pendientes).
- README raíz estaba eliminado en el árbol de trabajo; se conserva así en el
  respaldo.
- Base de datos real `backend/tachira_maps.db` **no se modificó**.

## Tests backend

Comando:

```powershell
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
```

Resultado:

```text
630 passed, 1 skipped, 2 deselected in 8.45s
```

## Build frontend islas

Comando:

```powershell
cd ui
npm.cmd run build
```

Resultado: build correcto.

```text
dist/islands.css   65.40 kB
dist/islands.js   592.64 kB
✓ built in 7.69s
```

Aviso: el chunk `islands.js` supera los 500 kB. No bloquea; se resolverá con
code-splitting en una fase posterior.

## Pendiente de validar

- Docker no está disponible en este entorno; el `Dockerfile` multi-stage y el
  `docker-compose.yml` deben probarse en una máquina con Docker.
- La advertencia de salida (`beforeunload`) se probó por sintaxis/build; falta
  la prueba manual: colocar un objeto, no guardar y cerrar la pestaña.
