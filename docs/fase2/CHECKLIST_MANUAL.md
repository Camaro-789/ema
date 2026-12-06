# Checklist manual — Fase 2 (Clientes/CRM)

## 1. Abrir el módulo

- [ ] Entrar con `admin`.
- [ ] En la barra lateral, pulsar el icono de **Clientes**.
- [ ] Se abre “Clientes / Abonados” con el proyecto activo.
- [ ] La lista arranca vacía o con los clientes existentes.

## 2. Cliente

- [ ] “Nuevo cliente” → completar nombre, documento, teléfono, dirección y coordenadas.
- [ ] Guardar: aparece el mensaje “Cliente guardado.” y el cliente en la lista.
- [ ] Buscar por nombre, documento o dirección.
- [ ] Filtrar por estado.
- [ ] Editar un campo y guardar.
- [ ] Si tiene coordenadas, pulsar el icono de mapa: el mapa vuela a esa ubicación.
- [ ] Eliminar el cliente: pide confirmación y desaparece de la lista.

## 3. Contrato

- [ ] Abrir un cliente → pestaña “Contratos”.
- [ ] Crear un contrato con plan, estado, precio y moneda.
- [ ] Guardar: aparece en la lista y el contador sube.
- [ ] Editar el contrato.
- [ ] Eliminar el contrato.

## 4. ONT

- [ ] Abrir un cliente → pestaña “ONT”.
- [ ] Crear una ONT con serie, modelo, MAC, estado y potencia.
- [ ] Guardar: aparece en la lista y el contador sube.
- [ ] Editar la ONT.
- [ ] Eliminar la ONT.

## 5. Historial

- [ ] Abrir la pestaña “Historial” de un cliente.
- [ ] Debe mostrar “Cliente creado” y los cambios de contrato/ONT.
- [ ] Cada entrada muestra fecha y usuario.
- [ ] Sin registros debe decir “Sin historial registrado”.

## 6. Roles

- [ ] Entrar con un usuario `lectura`.
- [ ] Puede listar y consultar clientes.
- [ ] No puede crear/editar/eliminar (la API responde 403).
- [ ] Entrar con `ingeniero` o `tecnico`: sí puede escribir.

## 7. Verificación automática

```powershell
cd D:\Desktop\VS\ema
powershell -ExecutionPolicy Bypass -File .\verificar_todo.ps1
```

- [ ] Pytest en verde.
- [ ] Build de islas en verde.
