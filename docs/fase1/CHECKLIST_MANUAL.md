# Checklist manual — Fase 1

## 1. Arranque con auth

```powershell
cd backend
$env:AUTH_ENABLED="1"
$env:AUTH_SECRET="una-clave-larga"
$env:ADMIN_USERNAME="admin"
$env:ADMIN_PASSWORD="admin12345"
python -m uvicorn app.main:app --reload --port 8000
```

- [ ] Al abrir `http://127.0.0.1:8000/` aparece la pantalla de acceso.
- [ ] Usuario/contraseña incorrectos muestran error.
- [ ] `admin` / `admin12345` entra y recarga la app.
- [ ] El mapa se ve igual que antes.
- [ ] Arriba a la derecha aparece el usuario (iniciales + nombre/rol).
- [ ] Recargar la página mantiene la sesión.
- [ ] “Cerrar sesión” vuelve a la pantalla de acceso.

## 2. Usuarios y roles

- [ ] Abrir el menú de usuario → “Usuarios y roles”.
- [ ] Crear un usuario `lectura`.
- [ ] Cambiar su rol a `tecnico`.
- [ ] Desactivarlo y comprobar que no puede entrar.
- [ ] Resetear su contraseña.
- [ ] Eliminarlo.
- [ ] Entrar con un usuario que no sea admin: no debe ver “Usuarios y roles”.

## 3. Historial real

- [ ] Abrir un splitter → “Historial de cambios”.
- [ ] Sin eventos: debe decir “Sin historial registrado”, no inventar filas.
- [ ] Editar el splitter, guardar y volver a abrir: debe aparecer el evento.
- [ ] El usuario del evento debe ser el que hizo el cambio.

## 4. API

- [ ] `GET /api/elementos/todos?proyecto_id=1` sin token → 401.
- [ ] El mismo GET con `Authorization: Bearer <token>` → 200.
- [ ] `GET /api/auth/usuarios` con usuario `lectura` → 403.
- [ ] `GET /api/auditoria` con admin → lista de eventos.

## 5. Verificación automática

```powershell
cd D:\Desktop\VS\ema
powershell -ExecutionPolicy Bypass -File .\verificar_todo.ps1
```

- [ ] Pytest en verde.
- [ ] Build de islas en verde.
