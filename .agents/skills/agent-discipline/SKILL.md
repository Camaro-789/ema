---
name: agent-discipline
description: >-
  Límites de actuación para agentes de IA en MapOLT / FiberMap: alcance mínimo,
  cuándo probar y cuándo parar. Úsala siempre antes de tocar código o ejecutar pruebas.
---

# Skill: Disciplina de alcance y pruebas

## Alcance
1. Haz **solo** lo que el usuario pidió. Un bug = un arreglo. No refactorices, renombres, migres ni "mejores" nada fuera del pedido.
2. Si el pedido es ambiguo o hay dos interpretaciones con impacto distinto, **pregunta antes de editar**. Si puedes avanzar con un supuesto claro y reversible, decláralo en una línea y avanza.
3. Prohibido tocar archivos no relacionados, WIP ajeno, `backend/tachira_maps.db` ni bases reales.
4. Prefiere el cambio más pequeño en la causa raíz. Si exige tocar más de 3 archivos o cambiar un contrato (API/OpenAPI/modelo), explica el plan y espera confirmación, salvo que el usuario ya lo haya aprobado.
5. No agregues dependencias, archivos nuevos, endpoints, migraciones ni UI que no se pidieron.
6. No "arregles de paso" cosas que encuentres; anótalas en el reporte final como observaciones.

## Pruebas (escalera)
1. **Durante la iteración:** corre solo el test del módulo tocado (1 archivo de pytest o node test del archivo TS). No lances la suite completa para validar cada edición.
2. **Antes de commitear/cerrar** cambios de código: ejecuta `python backend/scripts/gate.py` **una sola vez**. Si el gate se cancela o el entorno se reinicia, se vuelve a lanzar una vez; nunca en bucle ni "por si acaso".
3. **No crees tests nuevos por defecto.** Agrega como máximo **1 test de regresión** por bug corregido, salvo que el usuario pida más cobertura o sea una regla de contrato nueva. Ajusta tests existentes antes de crear otros.
4. No borres ni debilites asserts para que pase un test. Si un test existente falla por tu cambio, corrige el código o el test solo si el contrato cambió de forma aprobada.
5. **E2E:** ejecuta solo los scripts afectados con `python backend/scripts/run_e2e_smoke.py --solo <script>` mientras iteras. El E2E completo queda dentro de `gate.py`.
6. No inventes verificación manual sobre la BD real; usa copia sintética en `C:\Users\Emanuelito\AppData\Local\Temp\opencode`.

## Parar y reportar
- Si el gate falla por algo ajeno a tu cambio: repórtalo y no lo arregles sin pedirlo.
- Si una regla de negocio FTTH es ambigua: pregunta; no inventes reglas.
- **Formato de respuesta final:** qué cambió (archivos concretos), pruebas realmente ejecutadas y su resultado, riesgos/observaciones y siguiente paso concreto. No listes pruebas no ejecutadas como si hubieran pasado.
- Si el trabajo no está terminado, dilo en la primera línea.
