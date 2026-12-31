---
name: ozmap-feature-checklist
description: >-
  Receta obligatoria para agregar cualquier funcionalidad nueva en MapOLT /
  FiberMap (estilo OZMap/Tomodat): backend primero, servicio y tipos TS en
  frontend/src/lib/, isla React + shadcn/ui en frontend/src/islands/, prueba E2E y gate
  único con trinquetes. Úsala antes de implementar cualquier feature nueva.
---

# Skill: Checklist de funcionalidad nueva (estilo OZMap)

Toda funcionalidad nueva debe seguir estos 5 pasos en orden. Si falta cualquiera,
no se considera terminada.

> Complementa `.agents/skills/sin-basura-arquitectura/SKILL.md` y
> `.agents/skills/anti-patch-refactor/SKILL.md`.

## 1. Backend primero (autoridad única)

- Reglas ópticas, validaciones de puertos, límites y cálculos van en
  `backend/app/domain/`. Nunca duplicarlos en el frontend.
- Endpoints en `backend/app/api/` respetando:
  - Aislamiento multiempresa (`tenant_id` / `app/tenant.py`).
  - Control de permisos por rol (`usuario_o_escritura` u otros guards de `app/auth.py`).
  - Auditoría de cambios si modifica datos del inventario.
- Si cambia el esquema de base de datos, crear migración Alembic versionada.
- Añadir pruebas unitarias/integración en `backend/tests/` contra BD sintética
  (nunca `backend/tachira_maps.db`).
- Mantener el contrato OpenAPI (`test_frontend_llama_rutas_existentes.py`): si
  se agregan rutas intencionalmente, actualizar la prueba en el mismo commit.

## 2. Servicio y tipos TypeScript en `frontend/src/lib/`

- Reutilizar `lib/api.ts`, `lib/auth/session.ts`, `lib/project/currentProject.ts`
  y `lib/events/appEvents.ts`.
- Tipos estrictos: **0 `any`**, **0 `as unknown as`**, **0 `@ts-ignore`**,
  **0 `@ts-expect-error`**, **0 `@ts-nocheck`**.
- Prohibido leer o escribir globals `window.*` de la aplicación.
- Prohibido emitir o escuchar eventos internos por `document`.

## 3. UI en `frontend/src/islands/` o `frontend/src/components/ui/`

- React 19 + TypeScript estricto + Tailwind CSS v4 (bajo `.shadcn-island`) +
  componentes `shadcn/ui`.
- Usar los shells compartidos (`WindowShell`, `PanelShell`, `ModalShell`,
  `PopupShell` + `ShellHeader`).
- Para confirmaciones o entradas de texto usar `useDialogs()` de
  `frontend/src/components/ui/confirm-dialog.tsx` (nunca `alert`, `confirm` ni `prompt`).
- Cero HTML manual (`innerHTML`, `dangerouslySetInnerHTML`, plantillas `<tag>`).
- Cero archivos nuevos en `frontend/js/` (la guardia de lista cerrada lo bloquea).
- Respetar `authSession.canWrite()` para ocultar/deshabilitar acciones de edición
  en usuarios de solo lectura (el backend igual lo verifica).

## 4. Cobertura E2E

- Añadir o ampliar el script smoke correspondiente en
  `backend/tests/e2e/herramientas/` cuando la funcionalidad tenga flujo de usuario.
- Registrarlo en `SUITE` dentro de `backend/scripts/run_e2e_smoke.py`.
- Antes de migrar una pantalla legacy sin cobertura, escribir primero el smoke
  E2E para garantizar no-regresión.

## 5. Gate único y trinquetes

1. Ejecutar el gate completo:
   ```powershell
   python backend/scripts/gate.py
   ```
   (Valida `ui build`, `ui lint` con tope de warnings, `pytest`, E2E smoke y que
   `backend/tachira_maps.db` siga intacta.)
2. Si el cambio retiró deuda legacy (diálogos nativos, eventos en `document`,
   `window.*`, `any`/`as unknown as`, archivos en `frontend/js/`, o warnings de
   `oxlint`), **bajar los topes** en
   `backend/tests/unit/test_sin_basura_arquitectura.py` y/o `MAX_LINT_WARNINGS`
   en `backend/scripts/gate.py` dentro del **mismo commit**.
3. Confirmar no-regresión en el proyecto `sasa` cuando se toquen cables,
   armario, caja/manga, lámparas/potencias o inspectores.
