# Deuda congelada (NO tocar sin pedido explícito)

Estos módulos y ventanas siguen congelados fuera del estándar React. **No se deben
modificar, migrar ni refactorizar** salvo que el usuario lo pida explícitamente en
su mensaje. Si una tarea los toca de forma indirecta, detenerse y preguntar antes
de editar.

- Cuerpos de los modales de información de Caja/Manga en
  `lib/popPapel/panelDerecho.ts`: OTDR (`mostrarModalOtdrV7`), resumen de potencia
  (`mostrarResumenPotenciaV7`) e inicio/fin de fibra (`mostrarInicioFinFibraV7`)
  siguen siendo DOM del motor dentro de `ModalShell`. El modal de vecinos ya es
  `VecinosModalIsland`.
