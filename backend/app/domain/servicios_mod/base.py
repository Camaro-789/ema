"""Constantes, control de revisión y generación de puertos."""
import re
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import ftth_logica as logica
from app.models import ftth_models as fisicos

from app.domain import reglas
from app.domain.errores import ErrorConflicto, ErrorNoEncontrado, ErrorRegla


CATEGORIAS_CONTENEDOR = ("armario", "cajanap", "manga", "odf", "olt", "splitter", "fusion")
TIPOS_EQUIPO = ("olt", "odf", "switch", "splitter")
DIVISION = re.compile(r"(\d+)\s*[xX:]\s*(\d+)")


def contenedor(db: Session, contenedor_id: int) -> fisicos.FtthElemento:
    elemento = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.id == contenedor_id)
        .first()
    )
    if not elemento:
        raise ErrorNoEncontrado(f"El contenedor #{contenedor_id} no existe.")
    if (elemento.categoria or "").lower() not in CATEGORIAS_CONTENEDOR:
        raise ErrorRegla(
            f"«{elemento.categoria}» no es un contenedor que conmute hilos.",
            codigo="contenedor_invalido",
        )
    return elemento


def revision(elemento) -> int:
    return int(getattr(elemento, "revision", 0) or 0)


def exigir_revision(elemento, base_revision: Optional[int]) -> None:
    if base_revision is None:
        return
    if int(base_revision) != revision(elemento):
        raise ErrorConflicto(
            f"La revisión cambió: el diagrama está en {revision(elemento)} y enviaste "
            f"{base_revision}. Recarga el diagrama antes de volver a intentar.",
            {"revision_vigente": revision(elemento)},
        )


def subir_revision(db: Session, contenedor_id: int) -> int:
    """Sube la revision EN LA BASE (atomico) y devuelve el valor nuevo.

    Se hace con un UPDATE (`revision = revision + 1`) para que dos escrituras
    simultaneas no puedan dejar el mismo numero.
    """
    db.query(fisicos.FtthElemento).filter(
        fisicos.FtthElemento.id == contenedor_id
    ).update({"revision": fisicos.FtthElemento.revision + 1},
             synchronize_session=False)
    return int(
        db.query(fisicos.FtthElemento.revision)
        .filter(fisicos.FtthElemento.id == contenedor_id)
        .scalar() or 0
    )


def _division(valor) -> Optional[str]:
    encontrado = DIVISION.search(str(valor or ""))
    return f"{encontrado.group(1)}x{encontrado.group(2)}" if encontrado else None


def _salidas(division: Optional[str], tipo: str, pedidas: Optional[int]) -> int:
    if pedidas:
        return int(pedidas)
    if division:
        encontrado = DIVISION.search(division)
        if encontrado:
            return int(encontrado.group(2))
    return 8 if tipo == "olt" else 24


def _dto_equipo(equipo) -> Dict[str, Any]:
    """Vista mínima del equipo para las respuestas de escritura."""
    return {
        "id": equipo.id,
        "tipo": equipo.tipo,
        "nombre": equipo.serie,
        "division": equipo.division,
        "puertos_in": equipo.puertos_in,
        "puertos_out": equipo.puertos_out,
        "perdida_db": equipo.atenuacion_db,
        "estado": equipo.estado,
        "bandeja_id": equipo.bandeja_id,
        "tipo_id": equipo.tipo_id,
    }


def _generar_puertos(db, elemento, equipo, tipo: str, salidas: int,
                     props_tipo: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    """Puertos con la etiqueta que espera PORT_TABLE (PON/SFP/RJ45/OUT/ODF)."""
    creados = []
    props = props_tipo or {}

    def anadir(direccion: str, numero: int, etiqueta: str, conector: Optional[str] = None):
        puerto = logica.FtthPuerto(
            proyecto_id=elemento.proyecto_id, dispositivo_id=equipo.id,
            elemento_id=elemento.id, direccion=direccion, puerto_no=numero,
            estado="libre", etiqueta=etiqueta, tipo_conector=conector,
        )
        db.add(puerto)
        creados.append(puerto)

    if tipo == "splitter":
        anadir("IN", 1, "IN")
        for numero in range(1, salidas + 1):
            anadir("OUT", numero, f"OUT {numero}")
    elif tipo == "odf":
        for numero in range(1, salidas + 1):
            anadir("BIDI", numero, f"ODF-{numero:02d}", "SC/APC")
    elif tipo == "olt":
        if props and any(k in props for k in ("puertos_pon", "puertos_sfp", "puertos_rj45_datos", "slots_detalle")):
            # Modelo enriquecido desde la plantilla de Tipos de Objetos
            cant_pon = int(props.get("puertos_pon") or salidas or 8)
            cant_sfp = int(props.get("puertos_sfp") if props.get("puertos_sfp") is not None else 2)
            cant_rj45 = int(props.get("puertos_rj45_datos") if props.get("puertos_rj45_datos") is not None else 0)
            tiene_mgmt = bool(props.get("puerto_mgmt", True))
            tiene_console = bool(props.get("puerto_console", True))

            p_no = 1
            for i in range(1, cant_pon + 1):
                anadir("OUT", p_no, f"PON {i}", "SC/UPC")
                p_no += 1
            for i in range(1, cant_sfp + 1):
                anadir("OUT", p_no, f"SFP {i}", "SFP")
                p_no += 1
            for i in range(1, cant_rj45 + 1):
                anadir("OUT", p_no, f"RJ45 {i}", "RJ45")
                p_no += 1
            if tiene_mgmt:
                anadir("OUT", p_no, "RJ45 MGMT", "RJ45")
                p_no += 1
            if tiene_console:
                anadir("OUT", p_no, "RJ45 CONSOLE", "RJ45")
                p_no += 1
        else:
            for numero in range(1, salidas + 1):
                anadir("OUT", numero, f"PON {numero}")
            for numero in range(1, 3):
                anadir("OUT", salidas + numero, f"SFP {numero}", "SFP")
    else:  # switch
        for numero in range(1, min(4, salidas) + 1):
            anadir("OUT", numero, f"SFP {numero}", "SFP")
        for numero in range(5, salidas + 1):
            anadir("OUT", numero, f"RJ45 {numero - 4}", "RJ45")

    db.flush()
    return [{"id": p.id, "puerto": p.etiqueta, "direccion": p.direccion} for p in creados]


