---
name: form-schema-contract
description: >-
  Contrato para formularios declarativos (catálogo de tipos, propiedades, inspectores):
  esquema único de campos y opciones {v,t}, sin "undefined" en selects.
---

# Skill: Contrato de formularios por esquema

## Regla de oro
Un formulario se DECLARA (lista de campos); no se programa campo por campo.

## Opciones de `select`
- Siempre `{ v: string, t: string }`. Nunca números ni strings sueltos en datos nuevos.
- Los renderizadores deben tolerar primitivos, pero no se debe depender de eso.
- Nunca interpolar `op.t` / `op.v` sin comprobar que existe; escapar con `escapeHtml`.

## Validación
- La regla de negocio vive en el backend (`backend/app/domain/`, `ftth_logica.py`).
- El frontend solo replica la regla para dar mensaje inmediato; el backend siempre revalida.
- Si el valor viene de un `select`, el backend recibe el valor ya convertido al tipo correcto (`Number(...)`).

## Pruebas obligatorias
- Para cada categoría del catálogo, ningún `<option>` renderizado contiene el texto `undefined`.
- Presets: aplicar cada preset deja el formulario en estado válido y guardable.
