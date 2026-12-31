# Deuda congelada (NO tocar sin pedido explícito)

Estos módulos y ventanas siguen congelados fuera del estándar React. **No se deben
modificar, migrar ni refactorizar** salvo que el usuario lo pida explícitamente en
su mensaje. Si una tarea los toca de forma indirecta, detenerse y preguntar antes
de editar.

- Cuerpo del modal de información de Caja/Manga en `lib/popPapel/panelDerecho.ts`:
  OTDR (`mostrarModalOtdrV7`) sigue siendo DOM del motor dentro de `ModalShell`.
  Los modales de vecinos, inicio/fin de fibra y resumen de potencia ya son
  `VecinosModalIsland`, `InicioFinFibraModalIsland` y `ResumenPotenciaModalIsland`.
