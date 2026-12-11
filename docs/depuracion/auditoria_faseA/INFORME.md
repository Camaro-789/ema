# Auditoría Fase A — resultado en vivo

Fecha: 2026-12-10 20:26:39

Total: 54 · PASS: 42 · FAIL: 7 · SKIP: 0 · NOTA: 5

| Sección | Prueba | Estado | Detalle |
|---|---|:---:|---|
| Sesión | pantalla de acceso | PASS |  |
| Sesión | login con credenciales | PASS |  |
| Sesión | global mapa | PASS |  |
| Sesión | global FTTHMapa | PASS |  |
| Sesión | global FTTHPopPapel | PASS |  |
| Sesión | global FTTHDiagrama | PASS |  |
| Sesión | global FTTHFibraInspector | PASS |  |
| Sesión | global FTTHCarpetas | PASS |  |
| Sesión | global ShadcnIslands | PASS |  |
| Proyecto y mapa | selector de proyectos incluye sasa | PASS |  |
| Proyecto y mapa | proyecto sasa activo | PASS | {'id': 5, 'nombre': 'sasa'} |
| Proyecto y mapa | mapa renderizado | PASS | {'mapa': True, 'canvas': True} |
| Capas | panel de capas abre | PASS |  |
| Capas | contenido del panel | NOTA | · ghgh + ✎ ✕ |
| Dashboard | dashboard abre | PASS | DASHBOARD DE INFRAESTRUCTURA Proyecto activo: sasa Total de elementos en mapa: 0 Tendido de fibra es |
| Dashboard | tarjetas de inventario visibles | PASS |  |
| Dashboard | resumen | NOTA | DASHBOARD DE INFRAESTRUCTURA Proyecto activo: sasa Total de elementos en mapa: 0 Tendido de fibra estimado: 0 m 0 Postes 0 Cajas NAP 0 Mangas 0 Armarios / POP 0 Cables 0 Ductos 0 OLTs 0 ODFs 0 Luminarias Datos en vivo desde SQLite / PostGIS |
| Postes | tipo de poste disponible | PASS | 26 |
| Postes | conteo inicial | PASS | 0 postes |
| Postes | dos clics en modo UNO = 1 pendiente | PASS | 1 |
| Postes | guardado crea 1 poste | PASS | 0 → 1 |
| Postes | numeración del poste nuevo | NOTA | #1 |
| Postes | borrar deja el conteo en el valor inicial | PASS | 0 |
| Motores | tipos necesarios disponibles | PASS | {'poste': 26, 'cajanap': 28, 'armario': 71, 'cables': 36, 'manga': None} |
| Motores | sembrado caja + armario + cable | PASS | {'poste': 112, 'caja': 113, 'armario': 114, 'cable': 115} |
| Motores | motor de armario abre | PASS | POP · Armario #114 Central Office Principal · Armario #114 PANEL DINÁMICO MATRIZ VER COMUNICACIÓN CERRAR 💾 GUARDAR + EQU |
| Motores | armario muestra equipos | PASS |  |
| Motores | motor de caja abre | PASS | CAJA NAP CAJA NAP · DIAGRAMA VISUAL 🗖 ✕ ☼ ⇐ ⇒ 1 2 3 4 5 6 7 8 9 10 11 12 CABLE AUDITORÍA 12-CABLE AUDITORÍA 1 Splitter 1 |
| Motores | caja ve el cable | PASS | cable presente |
| Motores | inspector de fibra abre | PASS |  |
| Motores | diagrama lógico abre | PASS |  |
| Motores | diagrama muestra el cable | PASS |  |
| Clientes | módulo de clientes abre | PASS |  |
| Clientes | crear cliente | PASS |  |
| Clientes | crear contrato | PASS |  |
| Clientes | crear ONT | PASS |  |
| Clientes | asignar puerto CTO | PASS |  |
| Clientes | liberar puerto CTO | PASS |  |
| Clientes | análisis de viabilidad | PASS |  |
| Clientes | capa de clientes en el mapa | PASS |  |
| Datos | botón Exportar red visible | PASS |  |
| Datos | exportar geojson | PASS | {'ok': True, 'status': 200, 'bytes': 3605, 'tipo': 'application/geo+json'} |
| Datos | exportar kml | PASS | {'ok': True, 'status': 200, 'bytes': 723, 'tipo': 'application/vnd.google-earth.kml+xml'} |
| Datos | exportar csv | PASS | {'ok': True, 'status': 200, 'bytes': 233, 'tipo': 'text/csv; charset=utf-8'} |
| Datos | importar KML (conversión) | PASS | {'success': True, 'format': 'kml', 'features': 1, 'geometry_types': ['Point'], 'geojson': {'type': 'FeatureCollection',  |
| Datos | la importación persiste en la red | FAIL | elementos 4 → 4 (esperado: no persiste aún) |
| Datos | brecha de importación | NOTA | convierte a GeoJSON pero no crea elementos en el inventario |
| Brechas | accesos del rail | NOTA | Dashboard, Clientes, Tipos de Objetos, Personalización, Capas del Proyecto |
| Brechas | módulo de reportes implementado | FAIL | rama wip-fase5-reportes, no fusionada |
| Brechas | órdenes de trabajo implementadas | FAIL | Fase 4 no ejecutada |
| Brechas | integración OLT/ONT implementada | FAIL | solo inventario manual |
| Brechas | fotos reales disponibles | FAIL | GET /fotos → [] |
| Brechas | multiempresa/tenant aplicado | FAIL | columnas preparadas, sin filtrado |
| Brechas | PostGIS/índice espacial | FAIL | SQLite sin índice espacial |

## Fallos de calidad (a corregir)

- Ninguno: los módulos existentes abrieron y respondieron.

## Brechas de paridad con OZMap (esperadas en Fase A)

- **Datos · la importación persiste en la red**: elementos 4 → 4 (esperado: no persiste aún)
- **Brechas · módulo de reportes implementado**: rama wip-fase5-reportes, no fusionada
- **Brechas · órdenes de trabajo implementadas**: Fase 4 no ejecutada
- **Brechas · integración OLT/ONT implementada**: solo inventario manual
- **Brechas · fotos reales disponibles**: GET /fotos → []
- **Brechas · multiempresa/tenant aplicado**: columnas preparadas, sin filtrado
- **Brechas · PostGIS/índice espacial**: SQLite sin índice espacial
