# Deuda congelada (NO tocar sin pedido explícito)

Estos módulos y ventanas siguen congelados fuera del estándar React. **No se deben
modificar, migrar ni refactorizar** salvo que el usuario lo pida explícitamente en
su mensaje. Si una tarea los toca de forma indirecta, detenerse y preguntar antes
de editar.

- Picker del Diagrama: solo el de cable (`#diag-cable-picker`) en
  `frontend/src/lib/diagrama/diagramaCablesModals.ts`; el de splitter ya es isla React.
- `#dynModal` de formularios complejos del POP
- Cuerpo de tablas del modal de información de Caja/Manga (sigue siendo DOM del
  motor dentro de `ModalShell`)
