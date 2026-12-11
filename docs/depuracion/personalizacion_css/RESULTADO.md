# Consolidación CSS — Personalización

> **Fecha:** 2026-12-11
> **Alcance:** pantalla de personalización (colores, etiquetas, plantillas, perfiles).

## Qué se retiró

| Archivo | Tamaño | Motivo |
|---|---:|---|
| `frontend/css/personalizacion-pro.css` | 10.7 KB | Solo estilaba el modal legacy `ftth-personalizacion.js`. |
| `frontend/js/catalogo/ftth-personalizacion.js` | 742 líneas | La pantalla activa es la isla React `PersonalizacionIsland`. |

También se quitaron sus etiquetas de `frontend/index.html` y se protegió
`FTTHPersonalizacion.init()` para que no falle si la isla aún no cargó.

## Verificación

1. Antes: `FTTHPersonalizacion.open('colores')` abrió la isla React.
2. Se retiraron CSS/JS legacy.
3. Después:
   - la isla sigue abriendo,
   - captura `despues/01_personalizacion.png` **idéntica** a `antes`,
   - smoke de motores en verde.

Script:

- `backend/tests/e2e/herramientas/verificar_personalizacion.py`

Evidencia:

- `docs/depuracion/personalizacion_css/antes/01_personalizacion.png`
- `docs/depuracion/personalizacion_css/despues/01_personalizacion.png`
- `docs/depuracion/personalizacion_css/smoke/`

## Resultado acumulado

```text
CSS inicial (armario + personalización): 309,532 bytes
CSS actual:                              285,434 bytes
Reducción:                                24,098 bytes (-7.8%)
JS legacy retirado:                       ~44 KB + 742 líneas
Cambio visual:                            ninguno
```

## Qué queda

- `tipos-pro.css`: el catálogo de tipos ya usa `TiposCatalogIsland`, pero el
  JS legacy `ftth-tipos.js` todavía provee `showToast`/`getTipos`; hay que
  desacoplar esos métodos antes de retirar CSS/JS.
- `prop-modal.css`: el modal legacy de propiedades del mapa sigue activo.
- `pop-diagrama.css` y `pop-papel-dinamico.css`: motores de armario y caja/manga.
- `style.css`: estilos globales; requiere limpieza manual por pantalla.
