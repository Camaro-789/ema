"""Anclaje de cables y CRUD de dispositivos dentro del contenedor."""
import re
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import ftth_logica as logica
from app.models import ftth_models as fisicos

from app.domain import reglas
from app.domain.errores import ErrorConflicto, ErrorNoEncontrado, ErrorRegla


from app.domain.servicios_mod.base import (
    CATEGORIAS_CONTENEDOR,
    DIVISION,
    TIPOS_EQUIPO,
    _division,
    _dto_equipo,
    _generar_puertos,
    _salidas,
    contenedor,
    exigir_revision,
    revision,
    subir_revision,
)

def cables_del_proyecto(db: Session, contenedor_id: int) -> Dict[str, Any]:
    """Cables REALES del proyecto y si se pueden anclar a este contenedor.

    Devuelve, por cable, sus dos extremos, cuáles están libres y si ya está
    anclado aquí. El frontend NO inventa cables: solo ofrece esta lista.
    """
    elemento = contenedor(db, contenedor_id)
    cables = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.proyecto_id == elemento.proyecto_id,
                fisicos.FtthElemento.categoria == "cables")
        .order_by(fisicos.FtthElemento.id)
        .all()
    )
    tipo_ids = {cable.tipo_id for cable in cables if cable.tipo_id}
    tipos = {}
    if tipo_ids:
        tipos = {
            tipo.id: tipo
            for tipo in db.query(fisicos.FtthTipo)
            .filter(fisicos.FtthTipo.id.in_(tipo_ids)).all()
        }
    hilos = {}
    if cables:
        from sqlalchemy import func
        filas = (
            db.query(logica.FtthCableFibra.elemento_id, func.count(logica.FtthCableFibra.id))
            .filter(logica.FtthCableFibra.elemento_id.in_([cable.id for cable in cables]))
            .group_by(logica.FtthCableFibra.elemento_id)
            .all()
        )
        hilos = {fila[0]: int(fila[1]) for fila in filas}

    lista = []
    for cable in cables:
        tipo = tipos.get(cable.tipo_id)
        props = getattr(tipo, "propiedades", None) or {}
        inst = cable.propiedades_instancia or {}
        nombre_cable = (
            inst.get("name")
            or inst.get("nombre")
            or props.get("codigo")
            or props.get("nombre")
            or getattr(tipo, "nombre_id", None)
            or f"Cable #{cable.id}"
        )
        aqui = ("A" if cable.extremo_A_id == elemento.id
                else "B" if cable.extremo_B_id == elemento.id else None)
        lista.append({
            "id": cable.id,
            "nombre": nombre_cable,
            "estructura": props.get("estructura") or inst.get("estructura"),
            "hilos": hilos.get(cable.id, 0) or int(props.get("fibras") or inst.get("fibras") or 0),
            "extremo_a_id": cable.extremo_A_id,
            "extremo_b_id": cable.extremo_B_id,
            "libre_a": cable.extremo_A_id is None,
            "libre_b": cable.extremo_B_id is None,
            "anclado_aqui": aqui,
            "anclable": bool(aqui is None and (cable.extremo_A_id is None
                                               or cable.extremo_B_id is None)),
        })
    return {"contenedor_id": elemento.id, "cables": lista,
            "revision": revision(elemento)}


def anclar_cable(db: Session, contenedor_id: int, datos: Dict[str, Any]) -> Dict[str, Any]:
    """Ancla un cable EXISTENTE al contenedor (no crea cables).

    · el cable debe ser del mismo proyecto y de categoría `cables`;
    · no puede estar ya anclado en este contenedor;
    · el extremo (A/B) tiene que estar libre. Si no se indica, se usa el libre.
    """
    elemento = contenedor(db, contenedor_id)
    cable_id = int(datos.get("cable_id") or 0)
    cable = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.id == cable_id)
        .first()
    )
    if not cable:
        raise ErrorNoEncontrado(f"El cable #{cable_id} no existe.")
    if (cable.categoria or "").lower() != "cables":
        raise ErrorRegla(
            f"El elemento #{cable_id} es «{cable.categoria}», no un cable.",
            codigo="no_es_cable",
        )
    if cable.proyecto_id != elemento.proyecto_id:
        raise ErrorRegla(
            f"El cable #{cable_id} es de otro proyecto ({cable.proyecto_id}).",
            codigo="cable_de_otro_proyecto",
        )
    if elemento.id in (cable.extremo_A_id, cable.extremo_B_id):
        raise ErrorConflicto(
            f"El cable #{cable_id} ya está anclado a este contenedor.",
            {"cable_id": cable_id},
        )

    extremo = str(datos.get("extremo") or "").upper()
    if extremo not in ("A", "B"):
        if cable.extremo_A_id is None:
            extremo = "A"
        elif cable.extremo_B_id is None:
            extremo = "B"
        else:
            raise ErrorConflicto(
                f"El cable #{cable_id} ya tiene sus dos extremos ocupados "
                f"(A=#{cable.extremo_A_id}, B=#{cable.extremo_B_id}).",
                {"cable_id": cable_id},
            )
    if getattr(cable, f"extremo_{extremo}_id") is not None:
        raise ErrorConflicto(
            f"El extremo {extremo} del cable #{cable_id} ya está ocupado por el "
            f"elemento #{getattr(cable, f'extremo_{extremo}_id')}.",
            {"cable_id": cable_id, "extremo": extremo},
        )

    setattr(cable, f"extremo_{extremo}_id", elemento.id)
    inst_cable = dict(cable.propiedades_instancia or {})
    inst_cable[f"extremo_{extremo}_id"] = elemento.id
    cable.propiedades_instancia = inst_cable
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(cable, "propiedades_instancia")
    from app.api import ftth_logica as logica_router
    logica_router.sincronizar_extremos_cable_a_hilos(db, cable)
    db.flush()
    return {
        "cable": {"id": cable.id, "extremo": extremo,
                  "extremo_a_id": cable.extremo_A_id,
                  "extremo_b_id": cable.extremo_B_id},
        "revision": revision(elemento),
    }


def _validar_tipo_equipo(db: Session, elemento, tipo_id, tipo: str) -> None:
    """El `tipo_id` debe existir, ser del MISMO proyecto y de la categoría correcta."""
    if tipo_id is None:
        return
    plantilla = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == int(tipo_id)).first()
    if not plantilla:
        raise ErrorRegla(f"El tipo #{tipo_id} no existe en el catálogo.",
                         codigo="tipo_no_existe")
    if plantilla.proyecto_id != elemento.proyecto_id:
        raise ErrorRegla(
            f"El tipo #{tipo_id} es de otro proyecto ({plantilla.proyecto_id}).",
            codigo="tipo_de_otro_proyecto",
        )
    esperada = "switches" if tipo == "switch" else tipo
    if (plantilla.categoria or "").lower() != esperada:
        raise ErrorRegla(
            f"El tipo #{tipo_id} es de «{plantilla.categoria}» y el equipo es «{tipo}».",
            codigo="tipo_de_otra_categoria",
        )


def _division_de_tipo(db: Session, tipo_id) -> Optional[str]:
    """División implícita de una plantilla del catálogo («Splitter … 1x16» → «1x16»).

    Permite que «+ EQUIPO» funcione con tipos que no traen `relacion_division` en
    sus propiedades: se busca en las propiedades y, si no está, en el nombre.
    """
    if tipo_id is None:
        return None
    plantilla = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == int(tipo_id)).first()
    if not plantilla:
        return None
    propiedades = plantilla.propiedades or {}
    for clave in ("relacion_division", "division", "ratio"):
        normal = _division(propiedades.get(clave))
        if normal:
            return normal
    import re
    encontrado = re.search(r"(\d+)\s*[xX]\s*(\d+)", str(plantilla.nombre_id or ""))
    if encontrado and encontrado.group(1) == "1":
        return f"1x{int(encontrado.group(2))}"
    return None


def crear_dispositivo(db: Session, contenedor_id: int, datos: Dict[str, Any]) -> Dict[str, Any]:
    """Crea un equipo dentro del contenedor y genera sus puertos según el tipo.

    Si llega `tipo_id`, se usa la plantilla del catálogo (propiedades, división,
    atenuación, clase AF/AC) y se valida que sea del proyecto y de la categoría.
    """
    elemento = contenedor(db, contenedor_id)
    tipo = str(datos.get("tipo") or "").lower()
    if tipo not in TIPOS_EQUIPO:
        raise ErrorRegla(
            f"Tipo de equipo no válido: «{tipo}». Usa {', '.join(TIPOS_EQUIPO)}.",
            codigo="tipo_equipo_invalido",
        )
    # El catálogo manda: si viene `tipo_id`, tiene que existir, ser del proyecto
    # y de la categoría correcta (así «+ EQUIPO» solo ofrece lo que hay en Tipos).
    _validar_tipo_equipo(db, elemento, datos.get("tipo_id"), tipo)
    tipo_id = datos.get("tipo_id")
    tipo_obj = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == tipo_id).first() if tipo_id else None
    props_tipo = (tipo_obj.propiedades or {}) if tipo_obj else {}

    division = _division(datos.get("division")) if tipo == "splitter" else None
    if tipo == "splitter" and not division:
        # El catálogo manda: si el tipo declara la división (propiedades o nombre),
        # no hace falta que el usuario la escriba otra vez.
        division = _division_de_tipo(db, tipo_id)
    if tipo == "splitter" and not division:
        raise ErrorRegla("El splitter necesita su división (1x8, 1x16…).",
                         codigo="division_requerida")
    if division and division not in reglas.reglas()["splitters"]["divisiones_balanceadas"]:
        raise ErrorRegla(
            "Splitter no balanceado: solo se admiten "
            f"{', '.join(reglas.reglas()['splitters']['divisiones_balanceadas'])}.",
            codigo="division_no_soportada",
        )
    salidas = _salidas(division, tipo, datos.get("puertos_out"))
    if tipo == "olt" and props_tipo:
        if props_tipo.get("puertos_pon"):
            salidas = int(props_tipo["puertos_pon"])
        elif props_tipo.get("slots_detalle"):
            suma_pon = sum(int(s.get("puertos", 0)) for s in props_tipo.get("slots_detalle", []))
            if suma_pon > 0:
                salidas = suma_pon
    if tipo == "odf" and props_tipo:
        # El catálogo manda, igual que los puertos PON de la OLT: la capacidad del
        # ODF sale de su plantilla (preset) y no hay que repetirla al instalarlo.
        capacidad = props_tipo.get("puertos") or props_tipo.get("capacidad_puertos")
        if capacidad:
            salidas = int(capacidad)

    equipo = logica.FtthDispositivo(
        proyecto_id=elemento.proyecto_id, elemento_id=elemento.id,
        bandeja_id=datos.get("bandeja_id"), tipo_id=tipo_id, tipo=tipo,
        serie=datos.get("nombre") or datos.get("serie"), division=division,
        puertos_in=1 if tipo == "splitter" else 0, puertos_out=salidas,
        atenuacion_db=(datos.get("perdida_db") if datos.get("perdida_db") is not None
                       else (reglas.perdida_splitter(division) if division else None)),
        estado=datos.get("estado") or "operativo",
    )
    db.add(equipo)
    db.flush()
    puertos = _generar_puertos(db, elemento, equipo, tipo, salidas, props_tipo=props_tipo)
    return {"dispositivo": _dto_equipo(equipo), "puertos": puertos,
            "revision": revision(elemento)}


def _secuencia_puertos_olt(props: Dict[str, Any], salidas_fallback: int = 8) -> List[tuple]:
    """Orden real de los puertos de una OLT: PON, SFP, RJ45, MGMT, CONSOLE."""
    pon = int(props.get("puertos_pon") or 0)
    if not pon and props.get("slots_detalle"):
        pon = sum(int(s.get("puertos", 0) or 0) for s in props["slots_detalle"])
    pon = pon or salidas_fallback
    sfp = int(props.get("puertos_sfp") if props.get("puertos_sfp") is not None else 2)
    rj45 = int(props.get("puertos_rj45_datos") if props.get("puertos_rj45_datos") is not None else 0)
    seq = [("PON", f"PON {i}", "SC/UPC") for i in range(1, pon + 1)]
    seq += [("SFP", f"SFP {i}", "SFP") for i in range(1, sfp + 1)]
    seq += [("RJ45", f"RJ45 {i}", "RJ45") for i in range(1, rj45 + 1)]
    if bool(props.get("puerto_mgmt", True)):
        seq.append(("MGMT", "RJ45 MGMT", "RJ45"))
    if bool(props.get("puerto_console", True)):
        seq.append(("CONSOLE", "RJ45 CONSOLE", "RJ45"))
    return seq


def _recomponer_puertos_olt(db: Session, elemento, equipo, tipo_nuevo) -> None:
    """Adapta los puertos de la OLT a su nuevo tipo SIN perder conexiones.

    Los puertos existentes conservan su id (y por tanto sus conexiones). Si un
    puerto conectado cambiaría de familia (p. ej. PON → SFP) se rechaza el cambio
    con un mensaje claro y no se toca nada.
    """
    puertos = (db.query(logica.FtthPuerto)
               .filter(logica.FtthPuerto.dispositivo_id == equipo.id)
               .order_by(logica.FtthPuerto.puerto_no, logica.FtthPuerto.id).all())
    tipo_viejo = (db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == equipo.tipo_id).first()
                  if equipo.tipo_id else None)
    seq_viejo = _secuencia_puertos_olt((tipo_viejo.propiedades or {}) if tipo_viejo else {},
                                       equipo.puertos_out or 8)
    seq_nuevo = _secuencia_puertos_olt(tipo_nuevo.propiedades or {}, equipo.puertos_out or 8)

    usados = set()
    for emp in db.query(logica.FtthEmpalme).filter(logica.FtthEmpalme.nodo_id == elemento.id).all():
        if emp.puerto_id:
            usados.add(int(emp.puerto_id))
        if emp.fibra_a_id and emp.fibra_a_id < 0:
            usados.add(-int(emp.fibra_a_id))
        if emp.fibra_b_id and emp.fibra_b_id < 0:
            usados.add(-int(emp.fibra_b_id))
        for clave in ("puerto_origen_id", "puerto_destino_id"):
            valor = (emp.propiedades or {}).get(clave)
            if valor:
                usados.add(int(valor))

    for idx, puerto in enumerate(puertos):
        if puerto.id not in usados:
            continue
        fam_vieja = seq_viejo[idx][0] if idx < len(seq_viejo) else "PON"
        fam_nueva = seq_nuevo[idx][0] if idx < len(seq_nuevo) else None
        if fam_nueva is None or fam_nueva != fam_vieja:
            raise ErrorRegla(
                f"No se puede cambiar el tipo: el puerto #{idx + 1} está conectado como {fam_vieja} "
                f"y en «{tipo_nuevo.nombre_id}» sería "
                f"{'inexistente' if fam_nueva is None else fam_nueva}. "
                "Desconéctalo o elige un tipo con puertos compatibles.",
                codigo="olt_tipo_incompatible")

    for idx, (_fam, etiqueta, conector) in enumerate(seq_nuevo):
        if idx < len(puertos):
            puertos[idx].etiqueta = etiqueta
            puertos[idx].puerto_no = idx + 1
            puertos[idx].tipo_conector = conector
        else:
            db.add(logica.FtthPuerto(
                proyecto_id=elemento.proyecto_id, dispositivo_id=equipo.id,
                elemento_id=elemento.id, direccion="OUT", puerto_no=idx + 1,
                estado="libre", etiqueta=etiqueta, tipo_conector=conector))
    for puerto in puertos[len(seq_nuevo):]:
        db.delete(puerto)
    equipo.puertos_out = len(seq_nuevo)
    db.flush()


CAMPOS_EDITABLES = ("nombre", "etiqueta", "etiquetas", "estado", "perdida_db", "division", "bandeja_id", "slots_detalle", "tipo_id")


def editar_dispositivo(db: Session, contenedor_id: int, dispositivo_id: int,
                       cambios: Dict[str, Any]) -> Dict[str, Any]:
    elemento = contenedor(db, contenedor_id)
    equipo = (
        db.query(logica.FtthDispositivo)
        .filter(logica.FtthDispositivo.id == dispositivo_id,
                logica.FtthDispositivo.elemento_id == elemento.id)
        .first()
    )
    if not equipo:
        raise ErrorNoEncontrado(
            f"El dispositivo #{dispositivo_id} no está en el contenedor #{contenedor_id}.")
    aplicados = {}
    if "tipo_id" in cambios and cambios["tipo_id"] is not None:
        nuevo_tipo_id = int(cambios["tipo_id"])
        if nuevo_tipo_id != equipo.tipo_id:
            tipo_obj = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == nuevo_tipo_id).first()
            if not tipo_obj:
                raise ErrorNoEncontrado(f"El tipo de objeto #{nuevo_tipo_id} no existe.")
            if equipo.tipo == "olt":
                _recomponer_puertos_olt(db, elemento, equipo, tipo_obj)
            equipo.tipo_id = nuevo_tipo_id
            aplicados["tipo_id"] = nuevo_tipo_id
    if "nombre" in cambios:
        equipo.serie = cambios.get("nombre") or None
        aplicados["nombre"] = equipo.serie
    if "estado" in cambios:
        estados = reglas.reglas()["estados_equipo"]
        if cambios["estado"] not in estados:
            raise ErrorRegla(f"Estado no válido. Usa: {', '.join(estados)}.",
                             codigo="estado_invalido")
        equipo.estado = cambios["estado"]
        aplicados["estado"] = equipo.estado
    if "perdida_db" in cambios:
        if equipo.tipo != "splitter" and cambios["perdida_db"] is not None:
            raise ErrorRegla("Solo un splitter tiene pérdida propia editable.",
                             codigo="perdida_no_aplica")
        equipo.atenuacion_db = cambios["perdida_db"]
        aplicados["perdida_db"] = equipo.atenuacion_db
    if "division" in cambios and equipo.tipo == "splitter":
        division = _division(cambios["division"])
        if not division:
            raise ErrorRegla("División no válida para el splitter.", codigo="division_invalida")
        equipo.division = division
        aplicados["division"] = division
    if "bandeja_id" in cambios:
        equipo.bandeja_id = cambios["bandeja_id"]
        aplicados["bandeja_id"] = equipo.bandeja_id
    if "etiquetas" in cambios or "etiqueta" in cambios:
        props = dict(equipo.propiedades or {})
        if "etiquetas" in cambios:
            props["etiquetas"] = cambios["etiquetas"]
            aplicados["etiquetas"] = cambios["etiquetas"]
        if "etiqueta" in cambios and cambios["etiqueta"]:
            props["etiqueta"] = cambios["etiqueta"]
            aplicados["etiqueta"] = cambios["etiqueta"]
        elif "etiquetas" in cambios and isinstance(cambios["etiquetas"], list) and len(cambios["etiquetas"]) > 0:
            props["etiqueta"] = cambios["etiquetas"][0]
            aplicados["etiqueta"] = props["etiqueta"]
        equipo.propiedades = props
        from sqlalchemy.orm.attributes import flag_modified
        flag_modified(equipo, "propiedades")
    if "slots_detalle" in cambios and equipo.tipo == "olt":
        if equipo.tipo_id:
            tipo_obj = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == equipo.tipo_id).first()
            if tipo_obj:
                props = dict(tipo_obj.propiedades or {})
                props["slots_detalle"] = cambios["slots_detalle"]
                tipo_obj.propiedades = props
                from sqlalchemy.orm.attributes import flag_modified
                flag_modified(tipo_obj, "propiedades")
        aplicados["slots_detalle"] = cambios["slots_detalle"]
    db.flush()
    return {"dispositivo": _dto_equipo(equipo), "cambios": aplicados,
            "revision": revision(elemento)}


def mover_dispositivo(db: Session, contenedor_id: int, dispositivo_id: int,
                      destino_id: int, posicion: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Mueve un equipo (con sus puertos y su posición) a otro gabinete."""
    origen = contenedor(db, contenedor_id)
    destino = contenedor(db, destino_id)
    equipo = (
        db.query(logica.FtthDispositivo)
        .filter(logica.FtthDispositivo.id == dispositivo_id,
                logica.FtthDispositivo.elemento_id == origen.id)
        .first()
    )
    if not equipo:
        raise ErrorNoEncontrado(
            f"El dispositivo #{dispositivo_id} no está en el contenedor #{contenedor_id}.")
    if destino.id == origen.id:
        raise ErrorRegla("El equipo ya está en ese contenedor.", codigo="mismo_contenedor")

    equipo.elemento_id = destino.id
    db.query(logica.FtthPuerto).filter(
        logica.FtthPuerto.dispositivo_id == equipo.id
    ).update({"elemento_id": destino.id}, synchronize_session=False)
    db.query(logica.FtthDiagramaPosicion).filter(
        logica.FtthDiagramaPosicion.dispositivo_id == equipo.id
    ).update({"elemento_id": destino.id}, synchronize_session=False)

    if posicion and posicion.get("x") is not None and posicion.get("y") is not None:
        fila = (
            db.query(logica.FtthDiagramaPosicion)
            .filter(logica.FtthDiagramaPosicion.dispositivo_id == equipo.id)
            .first()
        )
        if fila:
            fila.x, fila.y = float(posicion["x"]), float(posicion["y"])
        else:
            db.add(logica.FtthDiagramaPosicion(
                proyecto_id=destino.proyecto_id, elemento_id=destino.id,
                dispositivo_id=equipo.id, x=float(posicion["x"]), y=float(posicion["y"]),
            ))
    db.flush()
    # La capacidad en U de los gabinetes aún no está modelada (Fase 6): el
    # movimiento se permite y se informa `excede=False` en vez de inventar U.
    return {
        "dispositivo": _dto_equipo(equipo),
        "origen_id": origen.id,
        "destino_id": destino.id,
        "excede": False,
        "revision_destino": subir_revision(db, destino.id),
    }


def eliminar_dispositivo(db: Session, contenedor_id: int, dispositivo_id: int, forzar: bool = False) -> Dict[str, Any]:
    elemento = contenedor(db, contenedor_id)
    equipo = (
        db.query(logica.FtthDispositivo)
        .filter(logica.FtthDispositivo.id == dispositivo_id,
                logica.FtthDispositivo.elemento_id == elemento.id)
        .first()
    )
    if not equipo:
        raise ErrorNoEncontrado(
            f"El dispositivo #{dispositivo_id} no está en el contenedor #{contenedor_id}.")

    puertos = [
        fila.id for fila in db.query(logica.FtthPuerto.id)
        .filter(logica.FtthPuerto.dispositivo_id == equipo.id).all()
    ]
    conexiones = 0
    neg_puertos = [-p for p in puertos] if puertos else []
    if puertos:
        conexiones = db.query(logica.FtthEmpalme).filter(
            (logica.FtthEmpalme.puerto_id.in_(puertos)) |
            (logica.FtthEmpalme.fibra_a_id.in_(neg_puertos)) |
            (logica.FtthEmpalme.fibra_b_id.in_(neg_puertos))
        ).count()
        conexiones += db.query(logica.FtthConexionMeta).filter(
            logica.FtthConexionMeta.puerto_id.in_(puertos)).count()
    if conexiones and not forzar:
        mensaje = next(r["mensaje_es"] for r in reglas.reglas()["reglas"]
                       if r["id"] == "no_borrar_con_conexiones")
        raise ErrorConflicto(mensaje, {"conexiones": conexiones})

    if puertos:
        if neg_puertos:
            db.query(logica.FtthEmpalme).filter(
                (logica.FtthEmpalme.puerto_id.in_(puertos)) |
                (logica.FtthEmpalme.fibra_a_id.in_(neg_puertos)) |
                (logica.FtthEmpalme.fibra_b_id.in_(neg_puertos))
            ).delete(synchronize_session=False)
        db.query(logica.FtthConexionMeta).filter(
            logica.FtthConexionMeta.puerto_id.in_(puertos)
        ).delete(synchronize_session=False)
        borrados = db.query(logica.FtthPuerto).filter(
            logica.FtthPuerto.dispositivo_id == equipo.id
        ).delete(synchronize_session=False)
    else:
        borrados = 0
    db.query(logica.FtthDiagramaPosicion).filter(
        logica.FtthDiagramaPosicion.dispositivo_id == equipo.id
    ).delete(synchronize_session=False)
    db.delete(equipo)
    db.flush()
    return {"dispositivo_id": dispositivo_id, "puertos_eliminados": int(borrados or 0),
            "revision": revision(elemento)}


