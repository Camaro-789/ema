# Scripts de Utilidad Manual de Map OLT

Este directorio contiene utilidades y pruebas aisladas de ejecución manual.

## Clasificación por Acceso a Datos

### Scripts que MODIFICAN la Base de Datos Real (`tachira_maps.db`)
> ⚠️ **Precaución**: Estos scripts ejecutan sentencias DDL o DML sobre la base de producción local.
- `migrar.py`: Aplica migraciones DDL manuales sobre `tachira_maps.db`.
- `limpiar_datos_prueba.py`: Purgado de registros de prueba en tablas FTTH.
- `limpiar_huerfanos.py`: Limpieza de registros desvinculados.
- `diagnostico_capa_logica.py`: Diagnóstico con posible escritura de normalización.
- `snapshot_nodo.py`: Guarda snapshots en BD real.

### Scripts Seguros / Solo Lectura / Base de Pruebas
> ✅ **Seguros**: Operan sobre bases de prueba (`tachira_maps_test.db`), realizan comprobaciones sintácticas o son de solo lectura.
- `crear_base_prueba.py`: Genera `backend/tests/tachira_maps_test.db` con datos sintéticos.
- `versiones_entorno.py`: Imprime versiones de librerías instaladas.
- `ejecutar_prueba.py`: Ejecutor rápido de tests.
- `medir_nodo.py`: Medición de rendimiento en lectura.
- `prueba_cable_estructura.py`: Comprobación de modelos de cable.
- `prueba_cable_extremos_bidireccional.py`: Comprobación de extremos.
- `prueba_capa_logica.py`: Validación de reglas lógicas sobre base de pruebas.
- `prueba_contenedores.py`: Pruebas de contenedores nativos.
- `prueba_diagrama_posiciones.py`: Validación de coordenadas de diagrama.
- `prueba_frontend_capas.py`: Verificación de capas.
- `prueba_frontend_diagrama.py`: Verificación de sintaxis de diagrama.
- `prueba_frontend_hilos.py`: Verificación de asignación de hilos.
- `prueba_nodo.py`, `prueba_nodo_snapshot.py`: Pruebas de serialización de nodo.
- `prueba_plantilla_v25.py`: Validación de JSON de plantillas.
- `prueba_splitter_plantilla.py`: Validación visual de splitter.
