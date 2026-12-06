# Checklist manual — Fase 0

Marca cada punto después de probar en local.

## 1. Verificación automática

- [ ] `powershell -ExecutionPolicy Bypass -File .\verificar_todo.ps1`
- [ ] Resultado: `630 passed, 1 skipped, 2 deselected` (o más si agregamos tests).
- [ ] Build de islas: `TODO EN VERDE`.

## 2. La app sigue viéndose igual

- [ ] `cd backend; uvicorn app.main:app --reload --port 8000`
- [ ] Abrir `http://127.0.0.1:8000/`.
- [ ] Mapa, capas, panel de tipos, diagrama de armario, caja y manga se ven igual.
- [ ] No hay errores nuevos en la consola del navegador.

## 3. Red de seguridad de objetos pendientes

- [ ] Colocar un poste o cable sin pulsar GUARDAR.
- [ ] Intentar cerrar o recargar la pestaña.
- [ ] El navegador debe pedir confirmación.
- [ ] Guardar y repetir: ya no debe pedir confirmación.

## 4. Configuración

- [ ] Copiar `.env.example` a `.env` y ajustar valores.
- [ ] Probar `CORS_ORIGINS=*` en desarrollo.
- [ ] Probar `CORS_ORIGINS=http://127.0.0.1:8000` y confirmar que la app carga.
- [ ] Si se usa `clustering` de AI sin scikit-learn, debe responder 501 con
      mensaje claro, no un 500 genérico.

## 5. Docker (si hay Docker disponible)

- [ ] `docker compose build`
- [ ] `docker compose up`
- [ ] Abrir `http://127.0.0.1:8000/`.
- [ ] Confirmar que sirve frontend clásico e islas.
- [ ] Confirmar que aplica migraciones Alembic al arrancar.

## 6. Reportar

- [ ] Pegar el resultado de `verificar_todo.ps1`.
- [ ] Pegar cualquier error de consola o captura.
- [ ] Indicar qué pantalla se ve distinta (si alguna).
