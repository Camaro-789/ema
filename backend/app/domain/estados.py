"""Estados canónicos de elementos FTTH alineados con OZMap.

OZMap modela los estados de red con banderas booleanas por familia:

- Cajas (NAP/CTO) y POP/armario: ``implanted``, ``draft`` (en proyecto) y
  ``certified`` (certificado).
- Cable, splitter, OLT, DIO/ODF, switch y ducto: ``implanted``.
- Poste (``Pole``): ``usable`` + ``licensing.status`` y ``licensing.protocol``.
- Cliente FTTH: ``implanted``, ``certified`` y ``status`` (0 OK / 1 error).

En FiberMap se guarda el estado canónico dentro de ``propiedades_instancia`` y
se mantienen sincronizados los alias que usan las pantallas antiguas
(``estado_implantacion``, ``certificada``, etc.). Así los motores existentes y
los datos viejos siguen funcionando sin reescribir los motores congelados.
"""
from __future__ import annotations

import unicodedata
from typing import Any, Dict, Optional

# ── Familias de elementos ────────────────────────────────────────────────────
CATEGORIAS_CAJA = {"cajanap", "manga", "armario", "pop", "cto", "ce", "caja", "cajas"}
CATEGORIAS_BOOLEAN = {
    "cables", "cable", "splitter", "olt", "odf", "dio", "switch", "switches",
    "ducto", "reserva", "luminaria", "fusion", "poste_energia",
}
CATEGORIAS_POSTE = {"poste", "postes", "post", "pole", "poles"}

ESTADOS_CAJA = ("implantado", "en_proyecto", "certificado", "no_implantado")
ESTADOS_BOOLEAN = ("implantado", "no_implantado")
ESTADOS_POSTE = ("usable", "no_usable")

ETIQUETAS_ESTADO = {
    "implantado": "Implantado",
    "en_proyecto": "En proyecto",
    "certificado": "Certificado",
    "no_implantado": "No implantado",
    "usable": "Usable",
    "no_usable": "No usable",
}

ETIQUETAS_LICENCIA = {
    0: "Desconocido",
    1: "En revisión",
    2: "Licenciado",
}

# Colores de respaldo cuando la plantilla no trae color por estado.
COLOR_IMPLANTADO = "#0284c7"
COLOR_NO_IMPLANTADO = "#6b7280"
COLOR_EN_PROYECTO = "#d946ef"
COLOR_CERTIFICADO = "#16a34a"
COLOR_POSTE_NO_USABLE = "#ef4444"
COLOR_POSTE_REVISION = "#f59e0b"
COLOR_POSTE_LICENCIADO = "#16a34a"


def normalizar_categoria(categoria: Any) -> str:
    return str(categoria or "").strip().lower()


def es_caja(categoria: Any) -> bool:
    cat = normalizar_categoria(categoria)
    if cat in CATEGORIAS_CAJA:
        return True
    return any(cat.startswith(pref) for pref in ("cajanap", "caja", "manga", "armario", "pop"))


def es_poste(categoria: Any) -> bool:
    return normalizar_categoria(categoria) in CATEGORIAS_POSTE


def _texto_norm(valor: Any) -> str:
    texto = str(valor or "").strip().lower()
    texto = unicodedata.normalize("NFKD", texto)
    texto = "".join(ch for ch in texto if not unicodedata.combining(ch))
    return texto.replace("_", " ").replace("-", " ").strip()


def _bool(valor: Any, defecto: Optional[bool] = None) -> Optional[bool]:
    if isinstance(valor, bool):
        return valor
    if isinstance(valor, (int, float)):
        return bool(valor)
    if isinstance(valor, str):
        s = _texto_norm(valor)
        if s in {"true", "1", "si", "yes", "y", "on", "activo", "activa", "operativo", "operativa"}:
            return True
        if s in {"false", "0", "no", "n", "off", "inactivo", "inactiva"}:
            return False
    return defecto


def _leer_estado_legacy(props: Dict[str, Any]) -> Optional[str]:
    """Interpreta textos viejos (estado_implantacion / estado / certificada)."""
    for clave in ("estado_implantacion", "estado_red", "estado", "situacion", "status"):
        valor = props.get(clave)
        if not isinstance(valor, str):
            continue
        s = _texto_norm(valor)
        if s in {
            "implantado", "implantada", "implementado", "implementada", "implanted",
            "instalado", "instalada",
        }:
            return "implantado"
        if s in {
            "en proyecto", "en_proyecto", "proyecto", "proyectado", "proyectada",
            "draft", "in project", "in-project",
        }:
            return "en_proyecto"
        if s in {"certificado", "certificada", "certified"}:
            return "certificado"
        if s in {
            "no implantado", "no implantada", "no_implantado", "sin implantar",
            "no implanted", "not implanted", "desinstalado", "desinstalada",
        }:
            return "no_implantado"
    return None


def _leer_licencia(props: Dict[str, Any]) -> tuple[int, str]:
    raw = props.get("licensing_status")
    protocolo = props.get("licensing_protocol")
    lic = props.get("licensing")
    if isinstance(lic, dict):
        if raw is None:
            raw = lic.get("status")
        if protocolo in (None, ""):
            protocolo = lic.get("protocol")
    if raw is None:
        raw = props.get("licencia_estado")
    if protocolo in (None, ""):
        protocolo = props.get("licencia_protocolo") or props.get("protocolo")

    estado = 0
    if isinstance(raw, bool):
        estado = 2 if raw else 0
    elif isinstance(raw, (int, float)):
        estado = int(raw) if int(raw) in (0, 1, 2) else 0
    elif isinstance(raw, str):
        s = _texto_norm(raw)
        if s.isdigit():
            estado = int(s) if int(s) in (0, 1, 2) else 0
        elif s in {"licenciado", "licensed", "aprobado", "autorizado", "ok", "si", "yes", "true"}:
            estado = 2
        elif s in {"en revision", "revision", "under review", "revisando", "tramite", "pendiente"}:
            estado = 1
        elif s in {"desconocido", "unknown", "sin dato", "no", "false"}:
            estado = 0
    else:
        estado = 0
    return estado, str(protocolo or "").strip()


def _estado_caja(props: Dict[str, Any]) -> Dict[str, Any]:
    legacy = _leer_estado_legacy(props)

    draft_val = None
    for k in ("en_proyecto", "draft", "estado_proyecto", "proyecto"):
        if k in props and props.get(k) is not None:
            draft_val = _bool(props.get(k), None)
            if draft_val is not None:
                break
    if draft_val is None and legacy == "en_proyecto":
        draft_val = True

    cert_val = None
    for k in ("certificado", "certified", "certificada"):
        if k in props and props.get(k) is not None:
            cert_val = _bool(props.get(k), None)
            if cert_val is not None:
                break
    if cert_val is None and legacy == "certificado":
        cert_val = True

    impl_val = _bool(props.get("implantado"), None)
    if impl_val is None and legacy in {"implantado", "certificado"}:
        impl_val = True
    if impl_val is None and legacy == "no_implantado":
        impl_val = False

    en_proyecto = bool(draft_val)
    certificado = bool(cert_val)
    if en_proyecto:
        implantado = False
        certificado = False
        estado = "en_proyecto"
    elif certificado:
        implantado = True
        estado = "certificado"
    elif impl_val is False:
        implantado = False
        estado = "no_implantado"
    else:
        # Las cajas nuevas/antiguas sin bandera se consideran implantadas.
        implantado = True if impl_val is None else bool(impl_val)
        estado = "implantado"

    return {
        "estado": estado,
        "estado_label": ETIQUETAS_ESTADO[estado],
        "implantado": implantado,
        "en_proyecto": en_proyecto,
        "certificado": certificado,
        "draft": en_proyecto,
        "certified": certificado,
    }


def _estado_boolean(props: Dict[str, Any]) -> Dict[str, Any]:
    impl_val = _bool(props.get("implantado"), None)
    if impl_val is None:
        legacy = _leer_estado_legacy(props)
        if legacy == "no_implantado":
            impl_val = False
        elif legacy in {"en_proyecto"}:
            impl_val = False
        else:
            impl_val = True
    implantado = bool(impl_val)
    estado = "implantado" if implantado else "no_implantado"
    return {
        "estado": estado,
        "estado_label": ETIQUETAS_ESTADO[estado],
        "implantado": implantado,
        "en_proyecto": False,
        "certificado": False,
        "draft": False,
        "certified": False,
    }


def _estado_poste(props: Dict[str, Any]) -> Dict[str, Any]:
    usable_raw = props.get("usable")
    if usable_raw is None:
        usable_raw = props.get("utilizable")
    if usable_raw is None:
        usable_raw = props.get("implantado")
    usable = _bool(usable_raw, True)
    lic_status, lic_protocol = _leer_licencia(props)
    return {
        "estado": "usable" if usable else "no_usable",
        "estado_label": ETIQUETAS_ESTADO["usable" if usable else "no_usable"],
        "implantado": bool(usable),
        "en_proyecto": False,
        "certificado": False,
        "draft": False,
        "certified": False,
        "usable": bool(usable),
        "licensing_status": lic_status,
        "licensing_protocol": lic_protocol,
        "licensing_label": ETIQUETAS_LICENCIA.get(lic_status, "Desconocido"),
    }


def leer_estado(categoria: Any, props: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Devuelve el estado canónico + etiquetas a partir de la propiedades."""
    datos = props if isinstance(props, dict) else {}
    if es_caja(categoria):
        return _estado_caja(datos)
    if es_poste(categoria):
        return _estado_poste(datos)
    return _estado_boolean(datos)


def normalizar_propiedades(categoria: Any, props: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Devuelve una copia de ``props`` con las claves canónicas sincronizadas.

    Se conservan las claves antiguas que usan las pantallas existentes
    (``estado_implantacion``, ``certificada``, etc.) para no romper los
    motores congelados.
    """
    datos = dict(props or {})
    estado = leer_estado(categoria, datos)

    if es_caja(categoria):
        datos["implantado"] = bool(estado["implantado"])
        datos["en_proyecto"] = bool(estado["en_proyecto"])
        datos["certificado"] = bool(estado["certificado"])
        datos["draft"] = bool(estado["en_proyecto"])
        datos["certified"] = bool(estado["certificado"])
        datos["estado_implantacion"] = estado["estado_label"]
        datos["certificada"] = bool(estado["certificado"])
    elif es_poste(categoria):
        datos["usable"] = bool(estado["usable"])
        datos["licensing_status"] = int(estado["licensing_status"])
        datos["licensing_protocol"] = estado["licensing_protocol"]
        datos["licensing"] = {
            "status": int(estado["licensing_status"]),
            "protocol": estado["licensing_protocol"],
        }
        # Compatibilidad con pantallas que leen implantado en postes.
        datos["implantado"] = bool(estado["usable"])
    else:
        datos["implantado"] = bool(estado["implantado"])
        datos["en_proyecto"] = False
        datos["certificado"] = False
        datos["draft"] = False
        datos["certified"] = False
        datos["estado_implantacion"] = estado["estado_label"]
    return datos


def aplicar_actualizacion(
    categoria: Any,
    base: Optional[Dict[str, Any]],
    entrante: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """Fusiona un PATCH/PUT de ``propiedades_instancia`` sin perder estado.

    Si el cliente manda un estado legado (``estado_implantacion``) se descartan
    las banderas canónicas viejas para que el texto nuevo mande; si manda
    banderas canónicas, se descartan los textos legados viejos para que no
    pisen el estado nuevo. Si no manda nada de estado, se conserva el actual.
    """
    resultado = dict(base or {})
    cambios = dict(entrante or {})
    if not cambios:
        return normalizar_propiedades(categoria, resultado)

    claves_caja = {
        "implantado", "en_proyecto", "draft", "estado_proyecto", "proyecto",
        "certificado", "certified", "certificada", "estado_implantacion",
        "estado_red", "estado",
    }
    claves_bool = {"implantado", "estado_implantacion", "estado_red", "estado"}
    claves_poste = {
        "usable", "utilizable", "implantado", "licensing_status", "licensing_protocol",
        "licensing", "licencia_estado", "licencia_protocolo", "protocolo",
    }
    textos_estado = {"estado_implantacion", "estado_red", "estado"}

    if es_caja(categoria):
        presentes = claves_caja.intersection(cambios)
        if presentes:
            canonicas = presentes.intersection({
                "implantado", "en_proyecto", "draft", "estado_proyecto", "proyecto",
                "certificado", "certified", "certificada",
            })
            if canonicas:
                for k in textos_estado:
                    resultado.pop(k, None)
                cert_true = any(
                    _bool(cambios.get(k), False)
                    for k in ("certificado", "certified", "certificada")
                    if k in cambios
                )
                draft_true = any(
                    _bool(cambios.get(k), False)
                    for k in ("en_proyecto", "draft", "estado_proyecto", "proyecto")
                    if k in cambios
                )
                if cert_true:
                    for k in ("en_proyecto", "draft", "estado_proyecto", "proyecto"):
                        resultado.pop(k, None)
                    resultado["implantado"] = True
                if draft_true:
                    for k in ("certificado", "certified", "certificada"):
                        resultado.pop(k, None)
                if (
                    "implantado" in cambios
                    and not any(k in cambios for k in ("en_proyecto", "draft", "certificado", "certified", "certificada"))
                ):
                    for k in ("en_proyecto", "draft", "estado_proyecto", "proyecto",
                              "certificado", "certified", "certificada"):
                        resultado.pop(k, None)
            elif presentes.intersection(textos_estado):
                for k in claves_caja:
                    resultado.pop(k, None)
    elif es_poste(categoria):
        if "implantado" in cambios and "usable" not in cambios and "utilizable" not in cambios:
            resultado.pop("usable", None)
            resultado.pop("utilizable", None)
        if "licensing_status" in cambios and "licensing" not in cambios:
            resultado.pop("licensing", None)
            resultado.pop("licencia_estado", None)
        if "licensing_protocol" in cambios and "licensing" not in cambios:
            resultado.pop("licensing", None)
            resultado.pop("licencia_protocolo", None)
    else:
        if "implantado" in cambios:
            for k in textos_estado:
                resultado.pop(k, None)
        elif any(k in cambios for k in textos_estado):
            resultado.pop("implantado", None)

    resultado.update(cambios)
    return normalizar_propiedades(categoria, resultado)


def campos_feature(categoria: Any, props: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Campos planos que se añaden al ``properties`` de cada feature GeoJSON."""
    estado = leer_estado(categoria, props)
    salida: Dict[str, Any] = {
        "estado": estado["estado"],
        "estado_label": estado["estado_label"],
        "estado_implantacion": estado["estado_label"],
        "implantado": bool(estado["implantado"]),
        "en_proyecto": bool(estado["en_proyecto"]),
        "certificado": bool(estado["certificado"]),
        "draft": bool(estado["en_proyecto"]),
        "certified": bool(estado["certificado"]),
    }
    if es_poste(categoria):
        salida.update({
            "usable": bool(estado["usable"]),
            "licensing_status": int(estado["licensing_status"]),
            "licensing_protocol": estado["licensing_protocol"],
            "licensing_label": estado["licensing_label"],
        })
    return salida


def _color_tipo(tipo_props: Dict[str, Any], *claves: str) -> Optional[str]:
    for k in claves:
        v = tipo_props.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip()
    return None


def color_para_estado(
    categoria: Any,
    estado: Dict[str, Any],
    tipo_props: Optional[Dict[str, Any]],
    color_tipo: Optional[str] = None,
    color_personalizado: Optional[str] = None,
) -> str:
    """Color del feature según estado y colores configurados en la plantilla."""
    tp = tipo_props if isinstance(tipo_props, dict) else {}
    # Regla por familia:
    #  - Cajas/POP y postes: el estado especial (en proyecto / no implantado /
    #    no usable) pinta con el color de ese estado aunque el elemento tenga
    #    color propio; en estado normal se respeta el color propio.
    #  - Cables y demás elementos binarios (splitter, OLT, ODF, DIO, switch,
    #    ducto): el color propio del elemento SIEMPRE manda; si no hay color
    #    propio se usa el color del estado (colorNoImp para no implantado).
    if (
        isinstance(color_personalizado, str)
        and color_personalizado.strip()
        and estado.get("estado") not in {"en_proyecto", "no_implantado", "no_usable"}
    ):
        return color_personalizado.strip()
    base = color_tipo or tp.get("color_mapa") or COLOR_IMPLANTADO
    if es_poste(categoria):
        if not estado.get("usable", True):
            return _color_tipo(tp, "colorNoUsable", "colorNoUsableHex", "color_no_usable") or COLOR_POSTE_NO_USABLE
        lic = int(estado.get("licensing_status") or 0)
        if lic == 1:
            return _color_tipo(tp, "colorRevision", "color_revision") or COLOR_POSTE_REVISION
        if lic == 2:
            return _color_tipo(tp, "colorLicenciado", "color_licenciado") or COLOR_POSTE_LICENCIADO
        return _color_tipo(tp, "colorImp", "colorImplantado", "color_implantado") or base

    clave_estado = estado.get("estado")
    if es_caja(categoria):
        if clave_estado == "en_proyecto":
            return (
                _color_tipo(tp, "colorProj", "colorProyecto", "colorDraft", "color_draft", "colorEnProyecto", "color_en_proyecto")
                or COLOR_EN_PROYECTO
            )
        if clave_estado == "no_implantado":
            return (
                _color_tipo(tp, "colorNoImp", "colorNoImplantado", "color_not_implanted", "colorNotImplanted", "color_no_implantado")
                or COLOR_NO_IMPLANTADO
            )
        if clave_estado == "certificado":
            return (
                _color_tipo(tp, "colorCertificado", "colorCertified", "color_certificado", "colorImp", "colorImplantado", "color_implantado")
                or COLOR_CERTIFICADO
            )
        return _color_tipo(tp, "colorImp", "colorImplantado", "color_implantado") or base

    # Cable / splitter / OLT / ODF / DIO / switch / ducto
    # El color propio del elemento manda incluso en "No implantado": el estado
    # se sigue viendo en el sufijo de la etiqueta y en el grosor, pero no pisa
    # el color elegido en las propiedades.
    if isinstance(color_personalizado, str) and color_personalizado.strip():
        return color_personalizado.strip()
    if clave_estado == "no_implantado":
        return (
            _color_tipo(tp, "colorNoImp", "colorNoImplantado", "color_not_implanted", "colorNotImplanted", "color_no_implantado")
            or COLOR_NO_IMPLANTADO
        )
    return _color_tipo(tp, "colorImp", "colorImplantado", "color_implantado") or base


def grosor_para_estado(categoria: Any, estado: Dict[str, Any], tipo_props: Optional[Dict[str, Any]]) -> Optional[float]:
    if normalizar_categoria(categoria) not in {"cables", "cable"}:
        return None
    tp = tipo_props if isinstance(tipo_props, dict) else {}
    clave = "grosorImp" if estado.get("implantado", True) else "grosorNoImp"
    # Si la plantilla no define el grosor del estado, se usa el grosor normal de
    # la propia plantilla antes que un valor genérico: el cable conserva su
    # estructura también cuando está "No implantado".
    raw = tp.get(clave) or tp.get("grosor") or tp.get("grosorImp")
    if raw in (None, ""):
        return 4.0 if estado.get("implantado", True) else 3.5
    try:
        valor = float(raw)
        return max(1.0, min(valor, 12.0))
    except (TypeError, ValueError):
        return 4.0


# ── Cliente FTTH ─────────────────────────────────────────────────────────────
def estado_red_cliente(implantado: Any, certificado: Any) -> Dict[str, Any]:
    impl = bool(_bool(implantado, False))
    cert = bool(_bool(certificado, False))
    if cert:
        clave = "certificado"
        impl = True
    elif impl:
        clave = "implantado"
    else:
        clave = "no_implantado"
    return {
        "estado_red": clave,
        "estado_red_label": ETIQUETAS_ESTADO[clave],
        "implantado": impl,
        "certificado": cert,
    }
