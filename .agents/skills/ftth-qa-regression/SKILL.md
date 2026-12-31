---
name: ftth-qa-regression
description: >-
  Verificación de no-regresión para MapOLT / FiberMap antes de decir "listo":
  gate único, E2E aislado y reglas para no tocar la base real.
---

# Skill: QA de regresión FTTH

## Regla de oro
No ejecutes la suite completa en cada edición. Sigue la escalera de
`.agents/skills/agent-discipline/SKILL.md`:
1. Iterando: test del módulo tocado (`pytest <archivo>` / `node --test <archivo>`).
2. E2E afectado: `python backend/scripts/run_e2e_smoke.py --solo <script>`.
3. Antes de commitear/cerrar: `python backend/scripts/gate.py` **una sola vez**
   (build, lint, UI tests, pytest, E2E 22/22 y BD real intacta).

## Verificación manual en el proyecto `sasa` (solo si el usuario la pide)
- Armario #130: abre, diagrama carga, cables e hilos visibles.
- Propiedades de Armario: centrado, guarda y refleja el nombre en el mapa.
- Catálogo de tipos: crear un cable Drop (1, 2, 4, 6, 8 hilos) y uno con buffer.
- Postes: colocar varios y verificar `Poste #N` sin texto raro.
- Lámparas / potencias y splitters: sin cambios de valores.

## Reglas de pruebas
- Siempre BD sintética en memoria o transacción con rollback.
- Nunca borrar ni modificar registros de `backend/tachira_maps.db`.
- El build de Vite (`frontend/dist`) es necesario antes de Playwright; lo hace `gate.py`.
