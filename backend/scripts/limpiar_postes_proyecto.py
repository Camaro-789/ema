"""
limpiar_postes_proyecto.py

Borra TODOS los postes de un proyecto y deja su contador de numeración en 0,
para poder volver a colocar postes desde el número 1.

- Borra los postes y sus filas hijas (tubos, hilos, extremos, puertos, bandejas,
  posiciones, enlaces a carpetas) y limpia las referencias que queden colgando.
- Resetea `ftth_secuencias` de la clave `poste` de ese proyecto a 0.
- Hace copia de seguridad automática antes de escribir.

Uso (desde backend/):
    python scripts/limpiar_postes_proyecto.py --proyecto sasa            # simulación
    python scripts/limpiar_postes_proyecto.py --proyecto sasa --si       # aplica
    python scripts/limpiar_postes_proyecto.py --proyecto 5 --si          # por id

Sin `--si` no escribe nada: solo informa de lo que borraría.
"""
import argparse
import datetime
import os
import shutil
import sqlite3
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

# Hijos que cuelgan de un elemento (mismas reglas que la API al borrar).
HIJOS_POR_ELEMENTO = (
    ("ftth_cable_fibras", "fibra_b_id IN (SELECT id FROM ftth_cable_fibras WHERE elemento_id = :k)"),
    ("ftth_fibra_extremos", "fibra_id IN (SELECT id FROM ftth_cable_fibras WHERE elemento_id = :k)"),
    ("ftth_cable_fibras", "elemento_id = :k"),
    ("ftth_puertos", "elemento_id = :k"),
    ("ftth_dispositivos", "elemento_id = :k"),
    ("ftth_bandejas", "elemento_id = :k"),
    ("ftth_diagrama_posiciones", "elemento_id = :k"),
    ("ftth_carpeta_elementos", "elemento_id = :k"),
    ("carpeta_elementos", "elemento_id = :k"),
    ("ftth_cable_tubos", "elemento_id = :k"),
)

# Referencias que un poste borrado puede dejar colgando.
LIMPIAR_REFERENCIAS = (
    "UPDATE ftth_elementos SET poste_ref_id = NULL WHERE poste_ref_id = :k",
    "UPDATE ftth_fibra_extremos SET nodo_id = NULL WHERE nodo_id = :k",
    "UPDATE ftth_elementos SET extremo_A_id = NULL WHERE extremo_A_id = :k",
    "UPDATE ftth_elementos SET extremo_B_id = NULL WHERE extremo_B_id = :k",
)


def ruta_base(explicita=None):
    if explicita:
        return explicita
    return os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                        "tachira_maps.db")


def resolver_proyecto(cur, valor):
    """Acepta el id numérico o el nombre exacto del proyecto."""
    valor = str(valor).strip()
    if valor.isdigit():
        fila = cur.execute("select id, name from map_projects where id = ?", (int(valor),)).fetchone()
    else:
        fila = cur.execute("select id, name from map_projects where name = ?", (valor,)).fetchone()
    return fila


def main():
    ap = argparse.ArgumentParser(description="Borra todos los postes de un proyecto y resetea su numeración.")
    ap.add_argument("--proyecto", default="sasa", help="Nombre o id del proyecto (por defecto: sasa).")
    ap.add_argument("--si", action="store_true", help="Aplica el borrado (si no, solo informa).")
    ap.add_argument("--db", default=None, help="Ruta de la base (por defecto backend/tachira_maps.db).")
    args = ap.parse_args()

    ruta = ruta_base(args.db)
    if not os.path.exists(ruta):
        print(f"No existe la base: {ruta}")
        return 1
    print(f"Base: {ruta}" + ("" if args.si else "   [SIMULACIÓN: no se escribe nada]"))

    con = sqlite3.connect(ruta)
    cur = con.cursor()

    fila = resolver_proyecto(cur, args.proyecto)
    if not fila:
        print(f"No existe el proyecto: {args.proyecto}")
        con.close()
        return 1
    proyecto_id, proyecto_nombre = fila
    print(f"Proyecto: {proyecto_nombre} (id {proyecto_id})")

    ids = [r[0] for r in cur.execute(
        "select id from ftth_elementos where proyecto_id = ? and categoria = 'poste' order by id",
        (proyecto_id,),
    )]
    print(f"Postes a borrar: {len(ids)}")
    if not ids:
        print("No hay postes que borrar.")
    else:
        print(f"  ids: {ids}")

    if args.si:
        respaldo = ruta.replace(".db", f"_respaldo_postes_{datetime.datetime.now():%Y%m%d_%H%M%S}.db")
        shutil.copy2(ruta, respaldo)
        print(f"Copia de seguridad: {respaldo}")

    total_hijos = 0
    for elem_id in ids:
        for tabla, condicion in HIJOS_POR_ELEMENTO:
            sql = f"DELETE FROM {tabla} WHERE {condicion}"
            try:
                if args.si:
                    n = cur.execute(sql, {"k": elem_id}).rowcount or 0
                    total_hijos += n
                else:
                    n = cur.execute(
                        f"SELECT COUNT(*) FROM {tabla} WHERE {condicion}", {"k": elem_id}
                    ).fetchone()[0]
                    total_hijos += n
            except sqlite3.Error:
                pass  # tabla/columna ausente en esta base
        for sql in LIMPIAR_REFERENCIAS:
            try:
                if args.si:
                    cur.execute(sql, {"k": elem_id})
            except sqlite3.Error:
                pass

    if args.si:
        if ids:
            cur.executemany("DELETE FROM ftth_elementos WHERE id = ?", [(i,) for i in ids])
        cur.execute(
            "DELETE FROM ftth_secuencias WHERE proyecto_id = ? AND clave = 'poste'",
            (proyecto_id,),
        )
        con.commit()

    restantes = cur.execute(
        "select count(*) from ftth_elementos where proyecto_id = ? and categoria = 'poste'",
        (proyecto_id,),
    ).fetchone()[0]
    seq = cur.execute(
        "select ultimo from ftth_secuencias where proyecto_id = ? and clave = 'poste'",
        (proyecto_id,),
    ).fetchone()

    print(f"Filas hijas afectadas: {total_hijos}")
    print(f"Postes restantes en el proyecto: {restantes}")
    print(f"Secuencia de postes: {'sin fila (empezará en 1)' if seq is None else seq[0]}")
    if not args.si:
        print("\nRe-ejecuta con --si para aplicarlo.")
    con.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
