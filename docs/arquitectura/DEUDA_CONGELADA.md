# Deuda congelada (NO tocar sin pedido explícito)

Estos módulos y ventanas siguen congelados fuera del estándar React. **No se deben
modificar, migrar ni refactorizar** salvo que el usuario lo pida explícitamente en
su mensaje. Si una tarea los toca de forma indirecta, detenerse y preguntar antes
de editar.

- Formularios complejos del POP que se montan dentro de `#dynModal`
  (`lib/pop/engine/cabCableModals.ts`). El contenedor es `DynModalIsland`; los
  formularios de edición de equipos (`EquipoEditModalIsland`), cable real de
  Map OLT (`MapOltCableModalIsland`) y propiedades de cable de la vista
  dinámica (`DynViewCablePropsModalIsland`) ya son React; solo este formulario
  sigue siendo DOM del motor.
- Cuerpo de tablas del modal de información de Caja/Manga (sigue siendo DOM del
  motor dentro de `ModalShell`)
