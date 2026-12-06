---
name: anti-patch-refactor
description: >-
  Reglas para arreglar bugs en la causa raíz y no escribir código "a pata" ni miles de líneas.
  Úsala antes de agregar o modificar cualquier código en MapOLT / FiberMap.
---

# Skill: Anti-parche y refactor mínimo

## Antes de escribir código
1. Buscar si ya existe un helper o módulo que haga lo mismo (`Select-String` en `backend/`, `frontend/`, `ui/`).
2. Reproducir el bug y nombrar la causa raíz en una frase. Si no se puede, no se edita.
3. Elegir el cambio más pequeño que elimine la causa. Preferir borrar código a agregarlo.

## Prohibido
- `setTimeout` / `requestAnimationFrame` para "arreglar" layout o posición.
- Reposicionar con JS un elemento después de montarlo (centrar con CSS flexbox).
- Copiar y pegar la misma lógica en otro archivo: se extrae un helper.
- Estilos inline repetidos: van a una clase CSS.
- Reusar una clase global (`.inspector`, `.modal`) fuera de su contexto original.
- Arreglar un síntoma en el frontend cuando la regla vive en el backend (y viceversa).

## Límites
- Archivo nuevo de más de ~400 líneas: dividir en módulos.
- Función de más de ~60 líneas: extraer pasos con nombre.
- Los archivos congelados de `AGENTS.md` no se reescriben: solo se desacoplan.

## Al terminar
- Confirmar que no se introdujo duplicación (buscar de nuevo).
- Pasar los 3 gates de `AGENTS.md`.
