# Checklist manual — Fase 3

## 1. Asignar puerto

- [ ] Entrar con `admin`.
- [ ] Abrir **Clientes** y crear un cliente con latitud/longitud.
- [ ] Abrir el cliente → pestaña **CTO / Puerto**.
- [ ] Elegir una CTO con puertos libres.
- [ ] Elegir un puerto libre.
- [ ] Estado **Activa** → **Asignar puerto**.
- [ ] Aparece “Puerto asignado.” y el puerto en estado **Activa**.
- [ ] La CTO muestra un puerto libre menos.
- [ ] Intentar asignar el mismo puerto a otro cliente → error 409.

## 2. Reserva y activación

- [ ] Liberar el puerto.
- [ ] Asignar el mismo puerto como **Reservada**.
- [ ] El puerto queda en estado **Reservada**.
- [ ] Pulsar **Activar** → pasa a **Activa**.

## 3. Liberar y eliminar

- [ ] Pulsar **Liberar** → el puerto vuelve a **libre**.
- [ ] Eliminar el cliente: sus puertos deben quedar libres.
- [ ] La lista de puertos del cliente conserva el historial como **Liberada**.

## 4. Viabilidad

- [ ] En la pestaña **CTO / Puerto**, pulsar **Buscar cobertura**.
- [ ] Debe listar CTOs cercanas con puertos libres y distancia.
- [ ] Una CTO sin puertos libres no debe aparecer.
- [ ] Pulsar **Usar** en una CTO: se selecciona en el formulario.

## 5. Mapa

- [ ] Cerrar la ventana de clientes.
- [ ] El cliente con coordenadas aparece como punto en el mapa.
- [ ] El color del punto cambia según el estado del cliente.
- [ ] Pulsar el punto: popup con nombre, código, dirección y **Abrir ficha**.
- [ ] **Abrir ficha** abre el cliente correcto.
- [ ] En el panel de capas, el checkbox **Clientes** muestra/oculta la capa.

## 6. Roles

- [ ] Un usuario `lectura` puede ver clientes, puertos y viabilidad.
- [ ] No puede asignar, reservar ni liberar (403).

## 7. Verificación automática

```powershell
cd D:\Desktop\VS\ema
powershell -ExecutionPolicy Bypass -File .\verificar_todo.ps1
```

- [ ] Pytest en verde.
- [ ] Build de islas en verde.
