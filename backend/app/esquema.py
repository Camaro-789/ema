"""Migraciones versionadas del esquema — reemplaza `asegurar_migraciones()`.

Reglas que cumple (R2):
  · Solo cambios ADITIVOS: columnas nuevas (nullable o con DEFAULT) y tablas nuevas.
  · Nunca DROP/TRUNCATE sobre datos existentes: las reversas solo quitan objetos
    que la propia migración creó.
  · Cada paso es atómico y queda registrado en `ftth_migraciones`.

Una sola fuente de DDL
----------------------
Los pasos viven AQUÍ y los ejecutan las revisiones de Alembic
(`backend/migrations/versions/0001…0004`), que solo llaman a estas funciones.

Así no hay dos verdades: `alembic upgrade head` es el único camino y el esquema
resultante es el mismo en SQLite y en PostgreSQL.

Uso (desde backend/):
    python -m alembic upgrade head
    python -m alembic downgrade -1
    python -m alembic current
    python scripts/migrar.py estado            (atajo equivalente)
"""
from typing import List

from sqlalchemy import inspect, text



def _es_postgres(engine) -> bool:
    return engine.dialect.name in ("postgresql", "postgres")


def _tablas(engine) -> set:
    return set(inspect(engine).get_table_names())


def _columnas(engine, tabla: str) -> set:
    inspector = inspect(engine)
    if tabla not in inspector.get_table_names():
        return set()
    return {columna["name"] for columna in inspector.get_columns(tabla)}


def _ejecutar(engine, sentencias: List[str]) -> None:
    with engine.begin() as conexion:
        for sentencia in sentencias:
            conexion.execute(text(sentencia))


def agregar_columna(engine, tabla: str, columna: str, ddl: str) -> bool:
    """ADD COLUMN idempotente. Devuelve True si la agregó."""
    if columna in _columnas(engine, tabla):
        return False
    _ejecutar(engine, [f"ALTER TABLE {tabla} ADD COLUMN {ddl}"])
    return True


def quitar_columna(engine, tabla: str, columna: str) -> bool:
    """DROP COLUMN idempotente (solo para columnas que creó una migración)."""
    if columna not in _columnas(engine, tabla):
        return False
    _ejecutar(engine, [f"ALTER TABLE {tabla} DROP COLUMN {columna}"])
    return True


def crear_tabla(engine, tabla: str, ddl: str) -> bool:
    if tabla in _tablas(engine):
        return False
    _ejecutar(engine, [ddl])
    return True


def quitar_tabla(engine, tabla: str) -> bool:
    if tabla not in _tablas(engine):
        return False
    _ejecutar(engine, [f"DROP TABLE {tabla}"])
    return True


def crear_indice(engine, tabla: str, nombre: str, ddl: str) -> bool:
    if tabla not in _tablas(engine):
        return False
    existentes = {indice["name"].lower() for indice in inspect(engine).get_indexes(tabla)}
    if nombre.lower() in existentes:
        return False
    _ejecutar(engine, [ddl])
    return True


def quitar_indice(engine, tabla: str, nombre: str) -> bool:
    """DROP INDEX idempotente."""
    if tabla not in _tablas(engine):
        return False
    existentes = {indice["name"].lower() for indice in inspect(engine).get_indexes(tabla)}
    if nombre.lower() not in existentes:
        return False
    _ejecutar(engine, [f"DROP INDEX IF EXISTS {nombre}"])
    return True


# ─────────────────────────────────────────────────────────────────────────────
# Pasos versionados (aditivos y reversibles)
# ─────────────────────────────────────────────────────────────────────────────

def _paso_1(engine) -> None:
    """Columnas del cable y del empalme (las que agregaba asegurar_migraciones)."""
    agregar_columna(engine, "ftth_elementos", "extremo_A_id",
                    "extremo_A_id INTEGER REFERENCES ftth_elementos(id) ON DELETE SET NULL")
    agregar_columna(engine, "ftth_elementos", "extremo_B_id",
                    "extremo_B_id INTEGER REFERENCES ftth_elementos(id) ON DELETE SET NULL")
    agregar_columna(engine, "ftth_elementos", "reserva_A_m", "reserva_A_m FLOAT DEFAULT 0")
    agregar_columna(engine, "ftth_elementos", "reserva_B_m", "reserva_B_m FLOAT DEFAULT 0")
    agregar_columna(engine, "ftth_empalmes", "puerto_id",
                    "puerto_id INTEGER REFERENCES ftth_puertos(id) ON DELETE SET NULL")
    agregar_columna(engine, "ftth_empalmes", "propiedades", "propiedades JSON DEFAULT '{}'")
    agregar_columna(engine, "ftth_empalmes", "extremo_a",
                    "extremo_a VARCHAR(10) NOT NULL DEFAULT 'entrada'")
    agregar_columna(engine, "ftth_empalmes", "extremo_b",
                    "extremo_b VARCHAR(10) NOT NULL DEFAULT 'salida'")


def _paso_1_reversa(engine) -> None:
    """No se revierte (R2): esas columnas están en uso desde el 23/09 y quitarlas
    rompería el esquema y los datos. Queda constancia en el registro."""
    return None


def _paso_2(engine) -> None:
    """Revisión por contenedor (concurrencia optimista)."""
    agregar_columna(engine, "ftth_elementos", "revision", "revision INTEGER NOT NULL DEFAULT 0")


def _paso_2_reversa(engine) -> None:
    quitar_columna(engine, "ftth_elementos", "revision")


def _ddl_tabla(engine, nombre: str, cuerpo: str) -> str:
    """CREATE TABLE con la PK adecuada al motor (SERIAL en PostgreSQL)."""
    pk = ("id SERIAL PRIMARY KEY" if _es_postgres(engine)
          else "id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT")
    return f"CREATE TABLE {nombre} ({pk}, {cuerpo})"


def _paso_3(engine) -> None:
    """Operaciones idempotentes por `operation_id` (Fase 2.3)."""
    ddl = _ddl_tabla(
        engine, "ftth_operaciones",
        "operation_id VARCHAR(36) NOT NULL,"
        " contenedor_id INTEGER NULL,"
        " tipo VARCHAR(40) NOT NULL,"
        " resultado TEXT NULL,"
        " creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " CONSTRAINT uq_ftth_operaciones_operation UNIQUE (operation_id),"
        " FOREIGN KEY(contenedor_id) REFERENCES ftth_elementos(id) ON DELETE CASCADE",
    )
    crear_tabla(engine, "ftth_operaciones", ddl)
    crear_indice(engine, "ftth_operaciones", "ix_ftth_operaciones_contenedor",
                 "CREATE INDEX ix_ftth_operaciones_contenedor "
                 "ON ftth_operaciones(contenedor_id)")


def _paso_3_reversa(engine) -> None:
    quitar_tabla(engine, "ftth_operaciones")


def _paso_4(engine) -> None:
    """Origen de señal y potencia TX (Fase 2.5: hoy no se guarda en ningún sitio)."""
    ddl = _ddl_tabla(
        engine, "ftth_conexion_meta",
        "contenedor_id INTEGER NOT NULL,"
        " empalme_id INTEGER NULL,"
        " puerto_id INTEGER NULL,"
        " fibra_extremo_id INTEGER NULL,"
        " origen_tipo VARCHAR(40) NULL,"
        " senal VARCHAR(10) NULL,"
        " tx_dbm DOUBLE PRECISION NULL,"
        " nota VARCHAR(300) NULL,"
        " creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " FOREIGN KEY(contenedor_id) REFERENCES ftth_elementos(id) ON DELETE CASCADE,"
        " FOREIGN KEY(empalme_id) REFERENCES ftth_empalmes(id) ON DELETE CASCADE,"
        " FOREIGN KEY(puerto_id) REFERENCES ftth_puertos(id) ON DELETE SET NULL,"
        " FOREIGN KEY(fibra_extremo_id) REFERENCES ftth_fibra_extremos(id) ON DELETE CASCADE",
    )
    crear_tabla(engine, "ftth_conexion_meta", ddl)
    crear_indice(engine, "ftth_conexion_meta", "ix_ftth_conexion_meta_contenedor",
                 "CREATE INDEX ix_ftth_conexion_meta_contenedor "
                 "ON ftth_conexion_meta(contenedor_id)")
    crear_indice(engine, "ftth_conexion_meta", "uq_ftth_conexion_meta_empalme",
                 "CREATE UNIQUE INDEX uq_ftth_conexion_meta_empalme "
                 "ON ftth_conexion_meta(empalme_id) WHERE empalme_id IS NOT NULL")


def _paso_4_reversa(engine) -> None:
    quitar_tabla(engine, "ftth_conexion_meta")


def _paso_5(engine) -> None:
    """Usuarios, roles y auditoría (Fase 1)."""
    bool_default = "TRUE" if _es_postgres(engine) else "1"

    ddl_usuarios = _ddl_tabla(
        engine, "usuarios",
        "tenant_id INTEGER NOT NULL DEFAULT 1,"
        " username VARCHAR(80) NOT NULL,"
        " email VARCHAR(255) NULL,"
        " nombre VARCHAR(120) NULL,"
        " password_hash VARCHAR(255) NOT NULL,"
        " rol VARCHAR(30) NOT NULL DEFAULT 'lectura',"
        f" activo BOOLEAN NOT NULL DEFAULT {bool_default},"
        " creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " ultimo_acceso TIMESTAMP NULL,"
        " CONSTRAINT uq_usuarios_username UNIQUE (username)",
    )
    crear_tabla(engine, "usuarios", ddl_usuarios)
    crear_indice(engine, "usuarios", "ix_usuarios_tenant",
                 "CREATE INDEX ix_usuarios_tenant ON usuarios(tenant_id)")
    crear_indice(engine, "usuarios", "ix_usuarios_rol",
                 "CREATE INDEX ix_usuarios_rol ON usuarios(rol)")

    ddl_auditoria = _ddl_tabla(
        engine, "auditoria",
        "tenant_id INTEGER NOT NULL DEFAULT 1,"
        " usuario_id INTEGER NULL,"
        " usuario_nombre VARCHAR(120) NULL,"
        " accion VARCHAR(80) NOT NULL,"
        " entidad VARCHAR(60) NULL,"
        " entidad_id VARCHAR(60) NULL,"
        " metodo VARCHAR(10) NULL,"
        " ruta VARCHAR(300) NULL,"
        " estado INTEGER NULL,"
        " ip VARCHAR(60) NULL,"
        " detalle TEXT NULL,"
        " creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
    )
    crear_tabla(engine, "auditoria", ddl_auditoria)
    crear_indice(engine, "auditoria", "ix_auditoria_entidad",
                 "CREATE INDEX ix_auditoria_entidad ON auditoria(entidad, entidad_id)")
    crear_indice(engine, "auditoria", "ix_auditoria_usuario",
                 "CREATE INDEX ix_auditoria_usuario ON auditoria(usuario_id)")
    crear_indice(engine, "auditoria", "ix_auditoria_creado",
                 "CREATE INDEX ix_auditoria_creado ON auditoria(creado_en)")


def _paso_5_reversa(engine) -> None:
    quitar_tabla(engine, "auditoria")
    quitar_tabla(engine, "usuarios")


def _paso_6(engine) -> None:
    """Clientes, contratos y ONT/ONU (Fase 2)."""
    ddl_clientes = _ddl_tabla(
        engine, "ftth_clientes",
        "tenant_id INTEGER NOT NULL DEFAULT 1,"
        " proyecto_id INTEGER NOT NULL,"
        " codigo VARCHAR(30) NULL,"
        " nombre VARCHAR(160) NOT NULL,"
        " documento VARCHAR(60) NULL,"
        " telefono VARCHAR(60) NULL,"
        " email VARCHAR(255) NULL,"
        " direccion VARCHAR(300) NULL,"
        " lat DOUBLE PRECISION NULL,"
        " lon DOUBLE PRECISION NULL,"
        " estado VARCHAR(30) NOT NULL DEFAULT 'activo',"
        " notas TEXT NULL,"
        " creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " CONSTRAINT uq_ftth_clientes_proyecto_codigo UNIQUE (proyecto_id, codigo),"
        " FOREIGN KEY(proyecto_id) REFERENCES map_projects(id) ON DELETE CASCADE",
    )
    crear_tabla(engine, "ftth_clientes", ddl_clientes)
    crear_indice(engine, "ftth_clientes", "ix_ftth_clientes_proyecto",
                 "CREATE INDEX ix_ftth_clientes_proyecto ON ftth_clientes(proyecto_id)")
    crear_indice(engine, "ftth_clientes", "ix_ftth_clientes_nombre",
                 "CREATE INDEX ix_ftth_clientes_nombre ON ftth_clientes(nombre)")
    crear_indice(engine, "ftth_clientes", "ix_ftth_clientes_documento",
                 "CREATE INDEX ix_ftth_clientes_documento ON ftth_clientes(documento)")
    crear_indice(engine, "ftth_clientes", "ix_ftth_clientes_estado",
                 "CREATE INDEX ix_ftth_clientes_estado ON ftth_clientes(estado)")

    ddl_contratos = _ddl_tabla(
        engine, "ftth_contratos",
        "tenant_id INTEGER NOT NULL DEFAULT 1,"
        " cliente_id INTEGER NOT NULL,"
        " plan VARCHAR(120) NULL,"
        " estado VARCHAR(30) NOT NULL DEFAULT 'activo',"
        " fecha_alta DATE NULL,"
        " fecha_baja DATE NULL,"
        " precio DOUBLE PRECISION NULL,"
        " moneda VARCHAR(10) NOT NULL DEFAULT 'USD',"
        " notas TEXT NULL,"
        " creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " FOREIGN KEY(cliente_id) REFERENCES ftth_clientes(id) ON DELETE CASCADE",
    )
    crear_tabla(engine, "ftth_contratos", ddl_contratos)
    crear_indice(engine, "ftth_contratos", "ix_ftth_contratos_cliente",
                 "CREATE INDEX ix_ftth_contratos_cliente ON ftth_contratos(cliente_id)")
    crear_indice(engine, "ftth_contratos", "ix_ftth_contratos_estado",
                 "CREATE INDEX ix_ftth_contratos_estado ON ftth_contratos(estado)")

    ddl_onts = _ddl_tabla(
        engine, "ftth_onts",
        "tenant_id INTEGER NOT NULL DEFAULT 1,"
        " cliente_id INTEGER NOT NULL,"
        " serie VARCHAR(120) NULL,"
        " modelo VARCHAR(120) NULL,"
        " mac VARCHAR(60) NULL,"
        " estado VARCHAR(30) NOT NULL DEFAULT 'instalada',"
        " potencia_dbm DOUBLE PRECISION NULL,"
        " elemento_id INTEGER NULL,"
        " puerto_id INTEGER NULL,"
        " notas TEXT NULL,"
        " creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " CONSTRAINT uq_ftth_onts_serie UNIQUE (serie),"
        " CONSTRAINT uq_ftth_onts_mac UNIQUE (mac),"
        " FOREIGN KEY(cliente_id) REFERENCES ftth_clientes(id) ON DELETE CASCADE,"
        " FOREIGN KEY(elemento_id) REFERENCES ftth_elementos(id) ON DELETE SET NULL,"
        " FOREIGN KEY(puerto_id) REFERENCES ftth_puertos(id) ON DELETE SET NULL",
    )
    crear_tabla(engine, "ftth_onts", ddl_onts)
    crear_indice(engine, "ftth_onts", "ix_ftth_onts_cliente",
                 "CREATE INDEX ix_ftth_onts_cliente ON ftth_onts(cliente_id)")
    crear_indice(engine, "ftth_onts", "ix_ftth_onts_estado",
                 "CREATE INDEX ix_ftth_onts_estado ON ftth_onts(estado)")
    crear_indice(engine, "ftth_onts", "ix_ftth_onts_elemento",
                 "CREATE INDEX ix_ftth_onts_elemento ON ftth_onts(elemento_id)")
    crear_indice(engine, "ftth_onts", "ix_ftth_onts_puerto",
                 "CREATE INDEX ix_ftth_onts_puerto ON ftth_onts(puerto_id)")


def _paso_6_reversa(engine) -> None:
    quitar_tabla(engine, "ftth_onts")
    quitar_tabla(engine, "ftth_contratos")
    quitar_tabla(engine, "ftth_clientes")


def _paso_7(engine) -> None:
    """Asignación/reserva de puertos CTO/splitter (Fase 3)."""
    ddl = _ddl_tabla(
        engine, "ftth_cliente_puertos",
        "tenant_id INTEGER NOT NULL DEFAULT 1,"
        " cliente_id INTEGER NOT NULL,"
        " elemento_id INTEGER NULL,"
        " puerto_id INTEGER NULL,"
        " estado VARCHAR(20) NOT NULL DEFAULT 'activa',"
        " fecha_asignacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
        " fecha_liberacion TIMESTAMP NULL,"
        " notas TEXT NULL,"
        " FOREIGN KEY(cliente_id) REFERENCES ftth_clientes(id) ON DELETE CASCADE,"
        " FOREIGN KEY(elemento_id) REFERENCES ftth_elementos(id) ON DELETE SET NULL,"
        " FOREIGN KEY(puerto_id) REFERENCES ftth_puertos(id) ON DELETE SET NULL",
    )
    crear_tabla(engine, "ftth_cliente_puertos", ddl)
    crear_indice(engine, "ftth_cliente_puertos", "ix_ftth_cliente_puertos_cliente",
                 "CREATE INDEX ix_ftth_cliente_puertos_cliente "
                 "ON ftth_cliente_puertos(cliente_id)")
    crear_indice(engine, "ftth_cliente_puertos", "ix_ftth_cliente_puertos_elemento",
                 "CREATE INDEX ix_ftth_cliente_puertos_elemento "
                 "ON ftth_cliente_puertos(elemento_id)")
    crear_indice(engine, "ftth_cliente_puertos", "ix_ftth_cliente_puertos_puerto",
                 "CREATE INDEX ix_ftth_cliente_puertos_puerto "
                 "ON ftth_cliente_puertos(puerto_id)")
    crear_indice(engine, "ftth_cliente_puertos", "ix_ftth_cliente_puertos_estado",
                 "CREATE INDEX ix_ftth_cliente_puertos_estado "
                 "ON ftth_cliente_puertos(estado)")
    crear_indice(engine, "ftth_cliente_puertos", "uq_ftth_cliente_puerto_activo",
                 "CREATE UNIQUE INDEX uq_ftth_cliente_puerto_activo "
                 "ON ftth_cliente_puertos(puerto_id) "
                 "WHERE estado IN ('activa', 'reservada')")


def _paso_7_reversa(engine) -> None:
    quitar_tabla(engine, "ftth_cliente_puertos")


def paso_orden_carpeta_elementos(engine) -> None:
    """Orden persistente de elementos dentro de cada carpeta."""
    agregar_columna(
        engine,
        "ftth_carpeta_elementos",
        "orden",
        "orden INTEGER NOT NULL DEFAULT 0",
    )


def paso_orden_carpeta_elementos_reversa(engine) -> None:
    quitar_columna(engine, "ftth_carpeta_elementos", "orden")


INDICES_ESCALABILIDAD = (
    ("ftth_elementos", "ix_ftth_elementos_proyecto_id",
     "CREATE INDEX ix_ftth_elementos_proyecto_id ON ftth_elementos(proyecto_id)"),
    ("ftth_elementos", "ix_ftth_elementos_proyecto_categoria",
     "CREATE INDEX ix_ftth_elementos_proyecto_categoria ON ftth_elementos(proyecto_id, categoria)"),
    ("ftth_elementos", "ix_ftth_elementos_tipo_id",
     "CREATE INDEX ix_ftth_elementos_tipo_id ON ftth_elementos(tipo_id)"),
    ("ftth_elementos", "ix_ftth_elementos_poste_ref_id",
     "CREATE INDEX ix_ftth_elementos_poste_ref_id ON ftth_elementos(poste_ref_id)"),
    ("ftth_elementos", "ix_ftth_elementos_extremo_a_id",
     "CREATE INDEX ix_ftth_elementos_extremo_a_id ON ftth_elementos(extremo_A_id)"),
    ("ftth_elementos", "ix_ftth_elementos_extremo_b_id",
     "CREATE INDEX ix_ftth_elementos_extremo_b_id ON ftth_elementos(extremo_B_id)"),
    ("ftth_tipos", "ix_ftth_tipos_proyecto_id",
     "CREATE INDEX ix_ftth_tipos_proyecto_id ON ftth_tipos(proyecto_id)"),
    ("ftth_carpetas", "ix_ftth_carpetas_proyecto_id",
     "CREATE INDEX ix_ftth_carpetas_proyecto_id ON ftth_carpetas(proyecto_id)"),
    ("ftth_carpeta_elementos", "ix_ftth_carpeta_elementos_carpeta_id",
     "CREATE INDEX ix_ftth_carpeta_elementos_carpeta_id ON ftth_carpeta_elementos(carpeta_id)"),
    ("ftth_carpeta_elementos", "ix_ftth_carpeta_elementos_elemento_id",
     "CREATE INDEX ix_ftth_carpeta_elementos_elemento_id ON ftth_carpeta_elementos(elemento_id)"),
)


def paso_indices_escalabilidad(engine) -> None:
    """Índices en FKs críticas de elementos, tipos y carpetas."""
    for tabla, nombre, ddl in INDICES_ESCALABILIDAD:
        crear_indice(engine, tabla, nombre, ddl)


def paso_indices_escalabilidad_reversa(engine) -> None:
    for tabla, nombre, _ddl in INDICES_ESCALABILIDAD:
        quitar_indice(engine, tabla, nombre)


# ─────────────────────────────────────────────────────────────────────────────
# Nombres públicos que usan las revisiones de Alembic
# (una sola fuente de DDL: las revisiones solo llaman a estas funciones)
# ─────────────────────────────────────────────────────────────────────────────

paso_columnas_cable = _paso_1
paso_columnas_cable_reversa = _paso_1_reversa
paso_revision = _paso_2
paso_revision_reversa = _paso_2_reversa
paso_operaciones = _paso_3
paso_operaciones_reversa = _paso_3_reversa
paso_conexion_meta = _paso_4
paso_conexion_meta_reversa = _paso_4_reversa
paso_auth_auditoria = _paso_5
paso_auth_auditoria_reversa = _paso_5_reversa
paso_crm_clientes = _paso_6
paso_crm_clientes_reversa = _paso_6_reversa
paso_cliente_puertos = _paso_7
paso_cliente_puertos_reversa = _paso_7_reversa

