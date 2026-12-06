---
name: ftth-qa-regression
description: >-
  Lista de verificación de no-regresión para MapOLT / FiberMap antes de decir "listo":
  gates, proyecto sasa, y reglas para pruebas sin tocar la base real.
---

# Skill: QA de regresión FTTH

## Gates (de AGENTS.md)
1. `cd ui && npm.cmd run build` → 0 errores.
2. `python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"` → todo en verde.
3. `git status --porcelain backend/tachira_maps.db` → sin cambios.

## Verificación manual en el proyecto `sasa`
- Armario #130: abre, diagrama carga, cables e hilos visibles.
- Propiedades de Armario: aparece centrado, guarda y refleja el nombre en el mapa.
- Catálogo de tipos: crear un cable Drop (1, 2, 4, 6, 8 hilos) y uno con buffer.
- Postes: colocar varios y verificar `Poste #N` sin texto raro.
- Lámparas / potencias y splitters: sin cambios de valores.

## Reglas de pruebas
- Siempre BD sintética en memoria o transacción con rollback.
- Nunca borrar ni modificar registros de `tachira_maps.db`.
- Tras cambiar JS/CSS, subir el `?v=` en `frontend/index.html`.
