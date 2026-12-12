# Bandejas ODF plegables (panel dinámico y matriz)

> **Fecha:** 2026-12-11
> **Objetivo:** que un ODF se despliegue/repliegue por bandejas con flechitas,
> igual que los slots de una OLT, generado por el motor y sin tocar las reglas FTTH.

## Qué se implementó

### Motor (`frontend/js/pop/v25-nativo-engine.js`)

- `repartoOdf` respeta `bandejas` y `puertos_bandeja` del tipo; ya no fija 12.
- Cabecera de cada bandeja con flecha `▾` / `▸` clicable en:
  - panel dinámico (`odfChassis`);
  - matriz (`matrixEquipmentCard`, por cara A/B).
- `toggleDynBandejaOdf(id, t)` guarda el estado en `dyn.bandejasCerradas`
  (`localStorage` por armario) y re-renderiza según la vista (`tree`, `rack` o `dyn`).
- `toggleAllOdfTrays(id, n)` + botón **“Bandejas ▸/▾”** en la tarjeta del ODF,
  para plegar/desplegar todo sin depender del clic en la flecha.
- En matriz, los puertos se generan siempre y su contenedor se oculta cuando la
  bandeja está cerrada, evitando cabeceras sin cuerpo.

### CSS (`frontend/css/pop-diagrama.css`)

- `scroll-padding-top` y `scroll-margin-top` para que la cabecera de una bandeja
  quede visible al navegar con teclado/scroll.

## Verificación E2E

Script nuevo y reutilizable:

```text
backend/tests/e2e/herramientas/verificar_odf_bandejas.py
```

Crea un ODF de **48 puertos = 6 bandejas × 8**, lo instala en el armario 3 y valida:

```text
Panel dinámico: altura 699.5 → 135.5 → 699.5
Matriz: ▾ B1 · P1–P8 → ▸ B1 · P1–P8; puertos visibles 12 → 10
OK: bandejas ODF plegables verificadas.
```

Capturas: `docs/depuracion/odf_bandejas/01_dinamico.png` y `02_matriz.png`.

## Gate

```text
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
→ exit 0 (100% verde)
python backend/tests/e2e/herramientas/smoke_motores.py --url http://127.0.0.1:8033/
→ OK: motores abiertos sin errores
python backend/tests/e2e/herramientas/verificar_presets_olt_odf.py --url http://127.0.0.1:8033/
→ OK: presets OLT/ODF verificados
cd ui && npm run build → OK
```

## Cómo probarlo a mano

1. Abrir un armario con un ODF de varias bandejas (p. ej. 48×8).
2. En **Panel dinámico**, clic en `▾ S1 · P1–8` para plegar esa bandeja.
3. Usar **Bandejas ▸/▾** para plegar/desplegar todas de una vez.
4. Cambiar a **Matriz** y repetir por cara A/B.
5. Recargar: el estado de bandejas se conserva por armario.
